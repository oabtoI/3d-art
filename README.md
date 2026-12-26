# 3D Gallery

I was thoroughly impressed by the 3D modeling abilities of Anthropic's Opus 5.6, so here are my own paintings, brought to life with its help :)

| The painting | The 3D scene |
| --- | --- |
| ![Acrylic painting of hanging televisions showing eyes and lips around a glowing bent figure](gallery/images/eyes.jpg) | ![The same painting rebuilt as a 3D scene](gallery/images/eyes-3d.jpg) |

**See it live: [oabto-gallery.vercel.app](https://oabto-gallery.vercel.app)**

## What's here

- **`gallery/`** is the website: a start page, then three spinning cubes, each wrapped in one of my paintings. Click a cube and the painting opens into its 3D scene. Drag to look around.
- **`eyes/`** is "Eyes for sale" as a 3D scene.
- **`big-eye/`** is "The watcher over the beds".
- **`lightbulb/`** is "The bulb between two worlds". Drag the line to move between the worlds.

The website uses its own copies of the scenes, in `gallery/scenes/`. After changing a scene, refresh the copies (this needs Node.js):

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
- Claude Opus 5.6

More of my work: [arianna-liu.vercel.app](https://arianna-liu.vercel.app)
