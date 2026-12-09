# Studio voice clips for alerts

The app plays short recorded clips (female and male) for alerts, so the voice is the same on every phone and works offline.
They are made with **Kokoro-82M** (Apache 2.0 licence, free for commercial use) and packed into `src/assets/voiceclips.js`.

To change a line or add a voice:
1. Edit `lines.json` (key: sentence). Use common words; a word the dictionary lacks stops the script and tells you which.
2. Download `kokoro-v1.0.onnx` and `voices-v1.0.bin` from github.com/thewh1teagle/kokoro-onnx (release model-files-v1.0), and clone `kokoro-onnx` and `hexgrad/misaki` next to `gen.py`.
3. `python3 gen.py af_heart am_michael` (female voice, male voice; other voices are listed in the voices file), then
   `for f in out/*.wav; do ffmpeg -y -i $f -ac 1 -ar 24000 -c:a libmp3lame -b:a 32k mp3/$(basename $f .wav).mp3; done`
4. `python3 pack.py mp3 ../../src/assets/voiceclips.js`, then rebuild the app.
