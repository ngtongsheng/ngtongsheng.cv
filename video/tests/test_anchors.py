from kit.anchors import LEAD, MIN_GAP, anchor_times, spoken_words, stem


def test_stems_match_across_inflections():
    assert stem("fails") == stem("failed") == "fail"
    assert stem("plans") == "plan"
    assert stem("git") == "git"


def test_word_time_is_its_character_share_of_the_voice():
    words = spoken_words("alpha beta", 10.0)
    assert [(w.stem, w.at) for w in words] == [("alpha", 0.0), ("beta", 6.0)]


def test_parts_land_on_the_word_that_names_them():
    narration = "First the request arrives. Then it plans. Then it builds. Then the review. That is all of it, really."
    vo = len(narration) / 10  # 10 characters per second keeps the arithmetic readable
    times = anchor_times(narration, vo, ["Request", "Plan", "Build", "Review"], earliest=0.5)
    for part, at in zip(["request", "plans", "builds", "review"], times, strict=True):
        assert at == round(narration.lower().index(part) / 10 - LEAD, 3)


def test_a_word_spoken_too_soon_after_the_last_part_is_skipped_for_a_later_one():
    narration = "Every draft merge request waits, and later the merge always asks me."
    times = anchor_times(narration, len(narration) / 10, ["Every draft", "The merge"], earliest=0.0)
    assert times[1] == round(narration.index("merge always") / 10 - LEAD, 3)


def test_unnamed_parts_are_spaced_between_named_neighbours_and_kept_apart():
    narration = "alpha " + "x " * 40 + "omega"
    vo = len(narration) / 10
    times = anchor_times(narration, vo, ["alpha", "nothing", "omega"], earliest=0.0)
    assert times[0] <= times[1] - MIN_GAP
    assert times[1] <= times[2] - MIN_GAP
    assert abs(times[1] - (times[0] + times[2]) / 2) < 0.01


def test_numbers_match_and_nothing_lands_after_most_of_the_voice():
    narration = "It has 28 skills and 20 hooks, and much more that goes on and on at the end."
    vo = 10.0
    times = anchor_times(narration, vo, ["28 skills", "20 hook scripts", "14 rule files"], earliest=0.0)
    assert times[0] == round(vo * narration.index("28") / len(narration) - LEAD, 3)
    assert times[2] <= vo * 0.85 + MIN_GAP
