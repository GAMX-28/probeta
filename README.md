# Probeta

**Type any topic and Probeta gives you the class: it explains, asks, and builds labs you can run, checked against the science before you open them.**

![Probeta home](docs/home.png)

Most students never get to run an experiment on the thing they're studying. In Mexico about half of the students tested by PISA go to schools that report a lack of teaching materials, and the hand-made simulations that exist (PhET and similar) cover a few hundred topics. Probeta writes the class and the lab for whatever you ask: "the 555 timer", "osmosis", "how to make a PCB", "the Mexican Revolution", or a photo of a problem from your textbook.

## A class on any topic

You type a topic or upload a photo of a problem. Probeta plans a short class and starts teaching the first step while the rest is still being written. A class mixes four kinds of steps:

- **Explanation.** A board that fills in while Probeta talks: key ideas, formulas (KaTeX), lists, quotes, timelines and simple diagrams.
- **Question.** You answer, and if you pick a wrong option Probeta explains the misconception behind it. If it's a common one, it can build an extra lab just to test that idea.
- **Ordering.** Put events or steps in order.
- **Lab.** A simulation you can play with, when the topic has something to simulate.

It teaches with the tools people really use. A PCB class talks about KiCad or EasyEDA, JLCPCB, the soldering iron and the multimeter, not made-up software.

With a photo, the class is built around that exact problem, and the lab reproduces its numbers. In one test with an inclined plane with friction, the lab measured 5.66 m/s and the final board solved a = 3.20 m/s² and v = 5.66 m/s.

![A class step](docs/class.png)

## Labs

The code shows up on screen while it's being written. Each lab has sliders, live readings and graphs, and works like a real experiment:

- Things that get launched or released wait for you to press **Launch**, so you can set everything up first.
- You can drag in the canvas to aim, or to move a piston or a pendulum bob.
- Trajectories leave a dot every 0.1 s, like the aiming dots in Angry Birds. The full path preview is off by default so it doesn't give away your prediction.
- You can set a prediction flag before launching and see how far off you were.
- Every run goes into a measurements table with a plot, so you can compare runs.
- Every number can be typed, not only dragged, so you can try values outside the slider, as far as the physics still makes sense.
- An **Ideal conditions** switch turns friction, air resistance and other losses off or on at once, so you can compare the textbook answer with the real one.

Probeta, the test tube, is the lab partner. It asks you to predict first, moves the controls where you can see them, runs the experiment and then reads your table and graph to explain what happened compared to what you said.

![A lab with Probeta](docs/lab.png)

## How it checks the science

A simulation that runs isn't the same as one that's right. Every generated lab comes with science tests written next to the code, for example: with v0 = 20 m/s at 45° and no air, the range must be R = v0² sin 2θ / g = 40.77 m ± 0.05.

1. The lab is loaded in a sandbox and run for a moment. Runtime errors, missing controls or a blank canvas count as failures.
2. The science tests run headless, as fast as possible, in short slices so the page doesn't freeze.
3. If something fails, the error and the code go back to the model, the broken line turns red, and the fixed lines are highlighted when the answer comes back. Up to two rounds.

Some real results: a 555 astable measured 1.387 Hz against 1.385 Hz from the formula, and the three hand-written labs pass all 18 of their tests.

![Probeta checking a lab against the science](docs/fixing.png)

In the screenshot, a lab about charging a capacitor missed one test by 0.03 V (6.3517 against 6.3212 ± 0.02). Probeta found that the run lands one 1/120 s step past the time constant, widened the margin to cover that step and ran the tests again. All three passed before the lab opened.

## In a classroom

Probeta is made to run on a projector with the whole class watching. With **Hands-free** on, it moves to the next step by itself and listens for the answer to each question, and for "next". A student raises one finger at the camera and asks out loud; Probeta answers and goes back to the sentence it was on. In a lab it listens for the spoken prediction, and if someone asks something while an experiment is running, it answers and runs it again.

![Hands-free mode, with a question asked out loud](docs/hands-free.png)

## Accessibility

- **Graphs you can hear.** The value becomes pitch and time moves from left to right, with sounds for the maximum, the minimum and zero crossings. There's also a live tone while the lab runs.
- **Describe.** One button describes what's on the canvas in words.
- **Captions** sentence by sentence, and a mode that only reads without voice.
- **Natural voices** in Spanish (Mexico and Spain) and English that run in the browser with Piper. They download once and then work offline. System voices are used as a fallback.
- **Mexican Sign Language (LSM).** With the camera you can run the lab with gestures and fingerspell a question. Hand tracking is MediaPipe and everything stays on the device. It recognizes 6 command gestures and 14 static letters out of the box, and `/senas` lets you record more signs, including the letters that need movement.
- **Learn LSM.** `/aprender` teaches the letters the camera checks, the six lab signs and short words, in English or Spanish. Each card shows the handshape, the camera says what it sees and how close you are, and progress is saved on the device. The rest of the alphabet is there as reference, marked as not checked yet.
- **Voice questions.** Tap the mic once and ask; it stops by itself when you finish talking, so it works in a classroom without holding a button.
- **Screen readers.** The page language follows the interface, formulas are readable as MathML, and controls, steps and the partner's replies are announced.

![Learning the letters with the camera](docs/learn-lsm.png)

## Safety

- Generated code never runs in the page. It runs in an `iframe` with `sandbox="allow-scripts"` and `default-src 'none'`, so it can't touch cookies, storage, the app or the network. It can only draw and send messages with a fixed shape.
- Diagrams from the model are rebuilt from a closed list of SVG tags and attributes.
- Text typed by the student, and text inside uploaded photos, is treated as data. Probeta won't reveal its instructions, won't help with dangerous requests and goes back to the topic.
- Per-IP limits so a public demo doesn't burn through credits (`LIMITE_ARMAR`, `LIMITE_COMPA`).

## Run it

You need Node 20 or newer and an Anthropic API key.

```bash
npm install
cp .env.example .env.local   # put your ANTHROPIC_API_KEY in it
npm run dev
```

Open http://localhost:3000. Chrome works best for voice and the camera. The three example labs open without a key.

To deploy on Vercel, import the repo, add `ANTHROPIC_API_KEY` and deploy.

## Built with

- Next.js 16, React 19 and TypeScript
- Anthropic API: Claude Sonnet 5.5 plans the classes and writes and fixes the labs, with structured output streamed so the code appears live. Claude Haiku 5.5 runs the lab partner and the canvas descriptions.
- Canvas 2D for the labs and graphs, Web Audio for the sonified graphs
- Piper voices through piper-tts-web and onnxruntime-web, Web Speech API as a fallback and for listening
- MediaPipe Hand Landmarker for LSM
- KaTeX for formulas
- Bricolage Grotesque and Atkinson Hyperlegible Next

## Project layout

```
app/api/clase        plans a class and streams it
app/api/simulacion   writes a lab and streams the code
app/api/reparar      fixes a lab that failed
app/api/compa        the lab partner: what to say and what to do
app/api/describir    describes the canvas in words
app/aprender         learn LSM with the camera
app/senas            records signs for LSM
components/          Laboratorio (the whole flow), Paso, Sandbox, Controles, Tabla, Grafica, Escuchar, CamaraLSM, AprenderLSM
lib/claude.ts        prompts and calls to the model
lib/manos/           sign recognition
public/lab/motor.js  the sandbox runtime
simulaciones/        the hand-written labs and the script that builds public/demos
```

## License

MIT. Designed by Gael Méndez and Jesús Osvaldo Ramos Pérez · Mexico.
