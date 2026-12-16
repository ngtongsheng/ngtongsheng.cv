import re

from kit.captions import scene_cues, split_cues, to_vtt

NARRATION = (
    "Every chapter becomes a pipeline. A script is written, the voice is synthesised, "
    "the scenes are composed, and the render is checked frame by frame."
)


def test_cues_fit_two_lines_of_42_chars():
    for cue in scene_cues(NARRATION, 0.0, 9.0):
        assert 1 <= len(cue.lines) <= 2
        assert all(len(line) <= 42 for line in cue.lines)


def test_cues_keep_every_word_in_order():
    assert " ".join(split_cues(NARRATION)).split() == NARRATION.split()


def test_cues_tile_the_vo_span_by_character_share():
    cues = scene_cues(NARRATION, 7.0, 9.0)
    assert cues[0].start == 7.0
    assert cues[-1].end == 16.0
    for prev, nxt in zip(cues, cues[1:]):
        assert nxt.start == prev.end
    first_chars = len(" ".join(cues[0].lines))
    assert abs((cues[0].end - 7.0) - 9.0 * first_chars / sum(len(" ".join(c.lines)) for c in cues)) < 1e-9


def test_vtt_format():
    vtt = to_vtt(scene_cues("Hello there. This is a test.", 61.5, 2.0))
    assert vtt.startswith("WEBVTT\n\n")
    stamps = re.findall(r"^(\d\d:\d\d:\d\d\.\d{3}) --> (\d\d:\d\d:\d\d\.\d{3})$", vtt, re.M)
    assert stamps[0] == ("00:01:01.500", "00:01:02.389")  # 12 of 27 chars of 2 s
    assert stamps[-1][1] == "00:01:03.500"
    assert vtt.endswith("\n") and "&amp;" not in vtt


def test_long_sentence_splits_evenly_without_a_one_word_tail():
    sentence = "It knows me, my team, my work, my habits and my rules, and it does routine work for me."
    chunks = split_cues(sentence)
    assert len(chunks) == 2
    assert all(len(c.split()) >= 4 for c in chunks)
    assert " ".join(chunks) == sentence


def test_two_line_cue_balances_its_lines():
    (cue,) = scene_cues("The sessions keep their memory in the work folder, with plans in git.", 0.0, 3.0)
    assert len(cue.lines) == 2
    assert abs(len(cue.lines[0]) - len(cue.lines[1])) <= 12
