import pytest

from nanocitation.ingest import ingest, Retriever


@pytest.fixture
def corpus(tmp_path):
    path = tmp_path
    ingest(store=path)
    return Retriever(path)
