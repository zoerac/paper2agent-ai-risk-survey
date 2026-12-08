import os
import sqlite3
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
CSV = Path.home() / "Documents/research/ss7k_core_ss_ai_stage1b_2477/papers.csv"
DEFAULT_MODEL = "deepseek-flash"
load_dotenv(ROOT / "backend/.env")


def csv_path():
    return Path(os.getenv("SS7K_CSV_PATH", str(CSV))).expanduser()


def store_path():
    return Path(os.getenv("NANOCITATION_STORE", str(ROOT / "work/store"))).expanduser()


@dataclass(frozen=True)
class LLMConfig:
    provider: str
    model: str
    base_url: str

    @classmethod
    def load(cls, mock=False):
        provider = "mock" if mock else os.getenv("LLM_PROVIDER", "deepseek")
        model = "mock" if provider == "mock" else os.getenv("LLM_MODEL", DEFAULT_MODEL)
        return cls(provider, model, os.getenv("LLM_BASE_URL", "https://api.deepseek.com"))

    def credentials(self):
        key = os.getenv("LLM_API_KEY") or os.getenv("DEEPSEEK_API_KEY")
        if key:
            return key, self.base_url
        if self.provider == "deepseek":
            db = Path.home() / "Library/Application Support/alma/chat_threads.db"
            try:
                with sqlite3.connect(db.as_uri() + "?mode=ro", uri=True) as conn:
                    row = conn.execute(
                        "SELECT api_key, base_url FROM providers WHERE id = ?", ("deepseek",)
                    ).fetchone()
            except sqlite3.Error:
                row = None
            if row and row[0]:
                return row[0], os.getenv("LLM_BASE_URL") or row[1] or self.base_url
        raise RuntimeError("未找到 LLM 凭据")
