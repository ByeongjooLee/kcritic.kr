# -*- coding: utf-8 -*-
"""맞춤 임베딩 2단계 공통 — bge-m3(XLM-RoBERTa large)를 PyTorch 로 돌리는 인코더.

모델 폴더에는 config.json 과 가중치(model.safetensors 또는 pytorch_model.bin)가 있어야 한다.
pytorch_model.bin 은 weights_only=True 로만 읽는다(피클에 든 코드를 실행하지 않는다).
토크나이저는 이미 쓰고 있는 bge-m3 ONNX 판의 tokenizer.json 을 그대로 쓴다.
벡터 = 첫 토큰(CLS)의 마지막 층 출력을 길이 1로 — Workers AI·ONNX 판과 같은 방식.
"""
import json, os, time
import numpy as np
import torch
from tokenizers import Tokenizer

PAD, EOS = 1, 2


def load_state(model_dir):
    st = os.path.join(model_dir, "model.safetensors")
    if os.path.exists(st):
        from safetensors.torch import load_file
        sd = load_file(st)
    else:
        sd = torch.load(os.path.join(model_dir, "pytorch_model.bin"), map_location="cpu", weights_only=True)
    out = {}
    for k, v in sd.items():
        k = k[len("roberta."):] if k.startswith("roberta.") else k
        if k.startswith("pooler.") or k.endswith("position_ids"): continue
        out[k] = v
    return out


class Encoder:
    def __init__(self, model_dir, tokenizer_json, device="cuda"):
        from transformers import XLMRobertaConfig, XLMRobertaModel
        cfg = json.load(open(os.path.join(model_dir, "config.json"), encoding="utf-8"))
        keep = ("vocab_size", "hidden_size", "num_hidden_layers", "num_attention_heads", "intermediate_size", "hidden_act",
                "hidden_dropout_prob", "attention_probs_dropout_prob", "max_position_embeddings", "type_vocab_size",
                "layer_norm_eps", "pad_token_id", "bos_token_id", "eos_token_id")
        self.model = XLMRobertaModel(XLMRobertaConfig(**{k: cfg[k] for k in keep}), add_pooling_layer=False)
        missing, unexpected = self.model.load_state_dict(load_state(model_dir), strict=False)
        missing = [m for m in missing if not m.endswith("position_ids")]
        assert not missing and not unexpected, (missing[:5], unexpected[:5])
        self.dev = torch.device(device); self.model.to(self.dev).eval()
        self.tok = Tokenizer.from_file(tokenizer_json); self.tok.no_padding(); self.tok.enable_truncation(512)

    def tokenize(self, texts, max_len=512):
        """글마다 토큰 번호 배열(최대 max_len). 잘린 글은 끝 토큰을 다시 붙인다."""
        self.tok.enable_truncation(max_len)
        out = []
        for i in range(0, len(texts), 4096):
            out += [np.asarray(e.ids, np.int64) for e in self.tok.encode_batch(texts[i:i + 4096])]
        return out

    @staticmethod
    def cut(ids, max_len):
        if len(ids) <= max_len: return ids
        c = ids[:max_len].copy(); c[-1] = EOS
        return c

    def batch(self, seqs):
        L = max(len(s) for s in seqs)
        ids = np.full((len(seqs), L), PAD, np.int64)
        for r, s in enumerate(seqs): ids[r, :len(s)] = s
        ids = torch.from_numpy(ids).to(self.dev)
        return ids, (ids != PAD).long()

    def forward(self, seqs):
        ids, mask = self.batch(seqs)
        h = self.model(input_ids=ids, attention_mask=mask).last_hidden_state[:, 0]
        return torch.nn.functional.normalize(h.float(), dim=-1)

    @torch.inference_mode()
    def embed(self, seqs, tokens_per_batch=24000, log=None):
        """토큰 배열 목록 → (n, 1024) float32. 길이순으로 묶는다."""
        order = np.argsort([len(s) for s in seqs])[::-1]
        out = np.zeros((len(seqs), self.model.config.hidden_size), np.float32)
        t0 = time.time(); k = 0
        while k < len(order):
            L = len(seqs[order[k]]); b = max(1, min(256, tokens_per_batch // L))
            idx = order[k:k + b]
            with torch.autocast("cuda", dtype=torch.float16):
                v = self.forward([seqs[i] for i in idx])
            out[idx] = v.cpu().numpy(); k += b
            if log and (k // b) % 200 == 0: log(f"  임베딩 {k}/{len(order)} {time.time() - t0:.0f}s")
        return out

    def save(self, out_dir, config_from):
        """가중치를 반정밀도 safetensors 로 남긴다(약 1.1GB)."""
        from safetensors.torch import save_file
        os.makedirs(out_dir, exist_ok=True)
        save_file({k: v.half().cpu() if v.is_floating_point() else v.cpu() for k, v in self.model.state_dict().items()},
                  os.path.join(out_dir, "model.safetensors"))
        with open(os.path.join(config_from, "config.json"), encoding="utf-8") as f: cfg = f.read()
        open(os.path.join(out_dir, "config.json"), "w", encoding="utf-8").write(cfg)
