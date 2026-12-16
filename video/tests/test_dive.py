from kit.dive import MIN_HOLD, MOVE, PULL, PULL_BEFORE_END, SETTLE_LEAD, land, plan


def test_the_camera_arrives_on_a_floor_as_its_first_word_is_heard():
    dive = plan([0.2, 4.0, 9.0], feed=14.0, duration=18.0)
    assert dive.arrives[1] == 4.0 + SETTLE_LEAD
    assert dive.arrives[2] == 9.0 + SETTLE_LEAD
    assert all(round(a - d, 3) == MOVE for d, a in zip(dive.departs, dive.arrives[1:], strict=True))


def test_a_floor_with_few_words_still_holds_long_enough_to_read():
    dive = plan([0.2, 0.9, 1.4], feed=10.0, duration=18.0)
    assert dive.departs[0] == 0.2 + MIN_HOLD
    assert round(dive.departs[1] - dive.arrives[1], 3) == MIN_HOLD


def test_the_pull_back_finishes_on_the_feed_word_when_the_holds_allow():
    dive = plan([0.2, 4.0, 9.0], feed=14.0, duration=18.0)
    assert dive.pull == 14.0 - PULL


def test_the_pull_back_waits_for_the_last_floor_and_leaves_the_stack_on_screen():
    held = plan([0.2, 4.0, 9.0], feed=9.5, duration=18.0)
    assert held.pull == round(held.arrives[-1] + MIN_HOLD, 3)
    squeezed = plan([0.2, 4.0, 9.0], feed=30.0, duration=14.0)
    assert squeezed.pull + PULL + PULL_BEFORE_END <= 14.0
    assert squeezed.pull >= squeezed.arrives[-1]


def test_a_part_lands_on_its_word_but_not_before_its_floor_is_near():
    assert land(5.0, arrive=3.0) == 5.0
    assert land(2.0, arrive=3.0) == 3.0 - SETTLE_LEAD
