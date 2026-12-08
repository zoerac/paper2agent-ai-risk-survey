from nanocitation.splitter import split_sentences, locate_exact_span


def test_glued_headings():
    raw = "PurposeThis study is novel.Methods We ran trials.ResultsThe effect persisted."
    sentences = split_sentences(raw)
    assert [s.section_label for s in sentences] == ["Purpose", "Methods", "Results"]
    assert all(raw[a:b] == s.text for s in sentences for a, b in [s.char_span])


def test_normalized_quote_and_sentence_preference():
    raw = "A  result. A result."
    assert locate_exact_span(raw, "A result.", ["S0"]) == ((0, 10), "A  result.")
