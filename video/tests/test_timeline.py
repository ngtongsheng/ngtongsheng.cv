from kit.timeline import plan, scene_duration, total


def test_duration_is_vo_plus_pad_rounded_up_to_a_quarter():
    assert scene_duration(2.9) == 3.5  # 3.5 exactly
    assert scene_duration(2.91) == 3.75
    assert scene_duration(0.4) == 1.0  # float noise must not add a step


def test_cumulative_starts_are_exact():
    vo = [(f"s{i}", 3.0 + i * 0.137) for i in range(1, 60)]
    slots = plan(vo)
    for prev, nxt in zip(slots, slots[1:]):
        assert nxt.start == prev.start + prev.duration
        assert nxt.start == round(nxt.start * 4) / 4
    assert total(slots) == sum(s.duration for s in slots)


def test_settle_point_is_one_second_before_scene_end():
    slots = plan([("s1", 2.9), ("s2", 4.0)])
    assert [s.settle for s in slots] == [2.5, 7.25]  # 3.5 + 4.75 - 1
