# Tidal · South Quay — Shrimp Trawler

Earn your first **£250** bringing brown shrimp back to the mainland. The six fishing grounds change with the tide. A good tow can fill the hold, but a squall or a hard landing can cost the entire catch. You can keep fishing after reaching the goal or explore the original five islands.

![Hauling the trawl at South Bank](Shrimp%20trawler.png)

## Play this branch

Run `node build.mjs` in this checkout and open **index.html** in Edge or Chrome. The entire game runs offline from this file. The downloads on the original release page contain the earlier exploration game. The [mainland-harbour branch](https://github.com/weijianzhg/tidal/tree/mainland-harbour) preserves the harbour version before fishing.

### Your first landing

1. You start just off South Quay pointing towards South Bank. Press **T** to set the trawl. The boat settles at about 2.7 kn. Watch the sounder for amber marks as the net passes over sand and mud 27 m astern.
2. Check the net weight after 30–60 seconds. Press **T** to stop, winch in the gear and tip the catch into the box. The hold takes 60 kg. A full hold triggers an automatic haul.
3. A successful haul marks South Quay on the compass. Steer there with **A / D** and adjust the throttle with **W / S**. The throttle stays where you leave it. If you went straight out, you can also reverse straight back with **S**. Use **Space** to brake.
4. Within 12 m of either side of the pier and below 4 kn, press **E** to moor. Press **T** to open the market and select **Sell catch**. Repair any damage for free. Close the market and press **E** to cast off.

Sales, total weight landed and earnings are saved in local browser storage when available. Use the same file path and browser profile to keep your balance. Reloading, restarting or losing the vessel discards the unsold catch.

### Find the next tow

Open the field guide with **G** or the chart with **M**. A bank on the chart marks suitable bottom. The best patches drift and thin out as you fish, and some banks can be empty. A new tide after each sale redistributes the shrimp. Try dusk with **L**. Press **H** to mark the harbour at any time.

Hard impacts damage the hull and can sink the boat. In squalls a loaded boat taking waves on its side can capsize. Watch the roll warning, haul the gear, slow down and follow the suggested game headings. **V** opens weather controls. **C** changes camera, **B** toggles sound and **P** pauses.

The guide draws on [MarLIN's brown shrimp profile](https://www.marlin.ac.uk/species/detail/2031) and [Seafish's shrimp beam trawl description](https://www.seafish.org/responsible-sourcing/fishing-gear-database/gear/beam-trawl-shrimp-beam-trawl/). The sounder, geography, weather response, catches and prices are simplified for play.

<details>
<summary>Original exploration release and installer instructions</summary>

Pilot an 11-metre launch through a chain of five islands. Follow the lighthouse, steer through a squall, or cut the engine and watch for humpbacks.

**[Download Tidal.html for Windows, macOS or Linux](https://github.com/weijianzhg/tidal/releases/latest/download/Tidal.html)** · [Windows ZIP with desktop shortcut](https://github.com/weijianzhg/tidal/releases/latest/download/Tidal-Windows.zip) · [All releases](https://github.com/weijianzhg/tidal/releases)

**Double-click the downloaded HTML file to play.** The entire game fits in one file, about 5.24 MB. It's free, works offline and needs no account, game launcher or programming tools.

![A humpback breaching beside the launch on the way to Beacon Isle](wildlife.png)

## Start playing

1. Download [Tidal.html](https://github.com/weijianzhg/tidal/releases/latest/download/Tidal.html) and keep it in a folder you can find again, such as Documents.
2. Open the downloaded file in a current desktop browser. Try Chrome or Edge first. If double-clicking opens a text editor, right-click the file and choose **Open with**. On a Mac, Control-click and choose **Open With**.
3. When the boat appears, hold **W** for one second, then release it. The boat keeps moving. Steer with **A** and **D**. Press **Space** to stop.

If you're on the GitHub release page, expand **Assets** and choose **Tidal.html**. The two **Source code** archives are for developers.

### Optional Windows desktop icon

1. Download [Tidal-Windows.zip](https://github.com/weijianzhg/tidal/releases/latest/download/Tidal-Windows.zip) (about 3.80 MB). It includes the same game.
2. Right-click the ZIP, choose **Extract All**, then **Extract**. Open the extracted folder.
3. Double-click **Install Tidal.cmd**. It uses Windows PowerShell to copy the game and its icon into your local app folder and create a **Tidal** shortcut on your desktop. It needs no administrator rights.
4. Double-click **Tidal** on the desktop. The shortcut uses Edge or Chrome when available.

If Windows blocks the script, keep your security settings on and open **Tidal.html** from the extracted folder. The game works without the shortcut.

On **macOS**, you can use **File → Make Alias** in Finder and drag the alias to your desktop. On **Linux**, you can keep **Tidal.html** directly on your desktop. If your file manager doesn't show desktop icons, bookmark the opened file in your browser.

## Can my computer run it?

| What to check | What Tidal needs |
| --- | --- |
| Graphics | A current browser that can run **WebGPU** or **WebGL2**. Enable graphics acceleration for best performance. WebGL 1 alone is insufficient. |
| CPU and memory | An integrated GPU can work. No specific CPU, dedicated graphics card or RAM minimum has been established. The WebGL2 path uses more CPU time for the waves. |
| Disk space | About **5.24 MB** for the portable game. Allow **20 MB** for the Windows ZIP, extracted files and installed copy together. |
| Controls | Keyboard and mouse or trackpad. Touch controls appear on small screens and touch devices. |
| Internet | Only needed for downloading the game or an update. The game makes no network requests. |

**Quick check on your laptop** — open the game in a window about 1280 × 720, press **W** and steer. Press **P** to see the graphics mode and current rendering resolution at the bottom of the pause menu. Both modes support the complete voyage. Tidal adjusts resolution as you play.

WebGPU runs the waves on the graphics processor with persistent foam and a soft glow. When WebGPU can't initialize, Tidal tries WebGL2 with a smaller wave simulation and simpler lighting. Browser, operating system and driver support can affect which mode you get.

### If the game doesn't start or runs slowly

- **Only text or code appears.** Open the downloaded file in a browser. If the filename ends in `.txt`, download **Tidal.html** again from [Releases](https://github.com/weijianzhg/tidal/releases/latest).
- **The screen stays on the loading message or shows a graphics error.** Update the browser, check that graphics acceleration is enabled in its system settings, then restart it. Try another current browser and check for graphics driver updates. Chrome users can check [Google's WebGPU troubleshooting guide](https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips).
- **The boat responds slowly.** Leave fullscreen, shrink the window and close other graphics-heavy tabs. The browser may be rendering in software.
- **No sound.** Press **B**. Audio starts off.

If the problem continues, [open an issue](https://github.com/weijianzhg/tidal/issues) with your operating system, browser version and the graphics mode shown when you pause, if available.

## Your first voyage

The gold compass marker points to your destination. Steer until it lines up with the centre of the compass. Get within 38 metres of shore to discover the island. The chart suggests another destination, or you can choose one yourself. Visit all five islands in any order and keep sailing after you finish.

For a wildlife sighting, stay near the starting point for the first 12 seconds and look to the right of the bow. The whale may dive early if you approach too closely. Weather changes automatically. Choosing a specific condition holds it until you select **Automatic**. The game skips lightning flashes when your system requests reduced motion.

| Action | Controls |
| --- | --- |
| Increase throttle / slow down and reverse | **W / S** or **↑ / ↓** |
| Steer left / right | **A / D** or **← / →** |
| Brake | **Space** |
| Open the chart and choose an island | **M** or click the map |
| Switch between chase and deck views | **C** |
| Look around / zoom / recenter | Drag / scroll / **R** |
| Choose weather | **V** |
| Toggle sound | **B** |
| Fullscreen where supported | **F** |
| Pause and settings | **P** or **Esc** |

On a touchscreen, steer on the left, control the engine on the right and pinch to zoom. Tap pause for sound and camera controls. Closing or refreshing the game starts a new voyage.

## Update or remove

**Portable file** — replace **Tidal.html** with the latest download to update. Delete the file and any shortcut or bookmark to remove it.

**Windows shortcut** — close Tidal. Press **Windows + R**, enter `%LOCALAPPDATA%\Tidal - The Five Isles` and press **Enter**. Replace **Tidal.html** there to update. The installer leaves existing files alone. To uninstall, delete **Tidal.html** and **Tidal.ico** in that folder, remove the empty folder, then delete the desktop shortcut.

</details>

## Build from source

For development, use Node.js 22.23 or later. The game has no npm dependencies. From the repository folder run

```sh
node build.mjs
node --test *.test.mjs
```

Open the generated **index.html** in a browser. The release file **Tidal.html** is the same file renamed. On Ubuntu, `node desktop/package-windows.mjs` rebuilds the game and creates the Windows ZIP using `gdk-pixbuf-thumbnailer` and `zip`.

The [game source](game) includes the helm, navigation, animals, shaders and synthesised audio. The wave spectrum and transforms are in [spectrum.js](spectrum.js), [ocean.wgsl](ocean.wgsl) and [cpu-fft.js](cpu-fft.js). The sky uses two AI-generated panoramas. Their prompts are in [assets](assets).

## License

Free to play, modify and share under the [MIT License](LICENSE).
