import pytest

from kit.mix import BED_LUFS, FADE, VOICE_LUFS, bed_filter, gain_db, parse_integrated, voice_filter

SUMMARY = """[Parsed_ebur128_0 @ 0x1] Summary:

  Integrated loudness:
    I:         -22.3 LUFS
    Threshold: -32.4 LUFS
"""


def test_reads_integrated_loudness_from_the_ebur128_summary():
    assert parse_integrated("noise\n" + SUMMARY) == -22.3


def test_silence_reads_as_minus_infinity():
    assert parse_integrated(SUMMARY.replace("-22.3", "-inf")) == float("-inf")


def test_missing_summary_is_an_error():
    with pytest.raises(ValueError):
        parse_integrated("no summary here")


def test_targets_keep_the_bed_about_30_db_under_the_voice():
    assert VOICE_LUFS - BED_LUFS >= 25
    assert gain_db(-22.3, VOICE_LUFS) == 6.3
    assert gain_db(-13.4, BED_LUFS) == -31.6


def test_bed_is_cut_to_length_and_faded_at_both_ends():
    f = bed_filter(-31.6, 96.25)
    assert "atrim=0:96.25" in f
    assert "volume=-31.6dB" in f
    assert f"afade=t=in:st=0:d={FADE}" in f
    assert f"afade=t=out:st={96.25 - FADE}:d={FADE}" in f


def test_voice_gain_is_limited_below_full_scale():
    f = voice_filter(6.3)
    assert "volume=6.3dB" in f
    assert "alimiter=limit=0.8913" in f
