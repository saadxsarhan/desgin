# Glute workout reel re-edit

`build_reel.py` rebuilds the reel from the original phone export with a consistent caption
design. The original captions were burned into the picture, so each one is erased with an
interpolating mask, the area behind the new card is frosted (blurred and darkened), and the
caption is redrawn in Inter Display with a kicker, title and subtitle.

Also applied: 1080x1920 upscale with light sharpening, a mild grade (contrast, saturation,
gamma), a soft vignette, a top progress bar, fade in and fade out, and a silent AAC track so
every platform accepts the file.

## Change the copy

Edit the `CAPTIONS` list at the top of `build_reel.py` (kicker, title, sub per card), then:

```
python3 build_reel.py path/to/original.mov glute-workout-reel.mp4
```

Requirements: ffmpeg, Python 3 with Pillow and NumPy, Inter fonts in
`/usr/share/fonts/opentype/inter`. The text-erase masks in `_cards/textmask*.png` were
measured from this specific source clip; a different source needs new masks.
