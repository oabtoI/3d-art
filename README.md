# 3D Gallery

I was thoroughly impressed by the 3D modeling abilities of Anthropic's Opus 5.6, so here are my own paintings, brought to life with its help :)

**See it live: [oabto-gallery.vercel.app](https://oabto-gallery.vercel.app)**

## The paintings

### Eyes for sale

| The painting | The 3D scene |
| --- | --- |
| ![Acrylic painting of hanging televisions showing eyes and lips around a glowing bent figure](gallery/images/eyes.jpg) | ![The 3D scene: blinking televisions hang around a glowing bent figure, seen through a broken red wall](screenshots/eyes.jpg) |

### The watcher over the beds

| The painting | The 3D scene |
| --- | --- |
| ![Acrylic painting of a winged creature covered in eyes floating above a hill of empty beds](gallery/images/watcher.jpg) | ![The 3D scene: the winged creature hovers over the beds in a purple cave under a cratered moon](screenshots/big-eye.jpg) |

### The bulb between two worlds

| The painting | The 3D scene |
| --- | --- |
| ![Acrylic painting of a light bulb, half glowing by a sea at sunset and half broken open in a garden](gallery/images/bulb.jpg) | ![The 3D scene: a glowing bulb lies across the line between a swirling sunset sea and a green garden](screenshots/lightbulb.jpg) |

## What's here

- **`gallery/`** is the website: a start page, then three spinning cubes, each wrapped in one of my paintings. Click a cube and the painting opens into its 3D scene. Drag to look around.
  Each scene has its own sound, made live in the browser (no audio files), and a mute button.
- **`eyes/`** is "Eyes for sale" as a 3D scene.
- **`big-eye/`** is "The watcher over the beds".
- **`lightbulb/`** is "The bulb between two worlds". Drag the line to move between the worlds; the sound follows it.

The website uses its own packed copies of the scenes, in `gallery/scenes/`, made to open quickly: the slow shapes are worked out ahead of time, each scene is one small file, and the graphics are prepared in the background while you look at the cubes. After changing a scene, refresh the copies (this needs Node.js and Google Chrome, and takes about half a minute):

```bash
gallery/sync.sh
```

## Run it

You need Python 3, a modern browser and an internet connection (the fonts and Three.js load from the web). There is nothing to build.

```bash
python3 -m http.server 8361 --directory gallery
```

Then open http://localhost:8361. To run one scene by itself, with all its controls, put its folder name in place of `gallery`.

## Made with

- Acrylic paint
- [Three.js](https://threejs.org) for the 3D scenes
- Plain HTML, CSS and JavaScript for the gallery
- The browser's Web Audio for the sounds
- Claude Opus 5.6

More of my work: [arianna-liu.vercel.app](https://arianna-liu.vercel.app)
