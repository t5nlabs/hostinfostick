// Connects to the board, and puts a Host Info Stick in write mode before ESP Web Tools starts.
// The two modes of the board have the same USB numbers, so the page asks the board: only our firmware answers PING.
const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const serial = navigator.serial;
const BROWSERS = "Use Google Chrome, Microsoft Edge, or Firefox 151 or later, on a computer.";
const START_LIMIT = 15000;   // ms for the installer to read the board and show its menu

function say(text, kind = "") {
  $("status").textContent = text;
  $("status").className = kind;
}

// The agent can use the port for a short time, so try more than one time.
async function open(port) {
  for (let i = 0; ; i++) {
    try { return await port.open({ baudRate: 115200 }); }
    catch (e) { if (i === 5 || port.connected === false) throw e; await sleep(500); }
  }
}

// Sends one line, and gives the first answer that agrees with the pattern, or null.
async function ask(port, text, pattern, ms) {
  const writer = port.writable.getWriter();
  const reader = port.readable.getReader();
  const timer = setTimeout(() => reader.cancel().catch(() => {}), ms);
  let got = "";
  try {
    await Promise.race([writer.write(new TextEncoder().encode(text)), sleep(ms)]);
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return null;
      got += new TextDecoder().decode(value);
      const m = got.match(pattern);
      if (m) return m;
    }
  } finally {
    clearTimeout(timer);
    await Promise.race([reader.cancel().catch(() => {}), sleep(300)]);
    reader.releaseLock();
    writer.releaseLock();
  }
}

// Gives "ready" (no answer: write mode or different firmware), "changed" (now in write mode) or "lost".
async function prepare(port) {
  let lost = false;
  const gone = () => { lost = true; };
  port.addEventListener("disconnect", gone);
  let result = "ready";
  try {
    await open(port);
    await port.setSignals({ dataTerminalReady: true });
    const pong = await ask(port, "\nPING\n", /PONG (\S+)/, 1500);
    if (pong) {
      say(`Host Info Stick ${pong[1]} found. The page now starts write mode.`);
      await ask(port, "BOOTLOADER\n", /OK BOOTLOADER/, 1500).catch(() => null);
      for (let i = 0; i < 20 && !lost && port.connected !== false; i++) await sleep(200);
      if (!lost && port.connected !== false) throw new Error("the board did not go into write mode");
      result = "changed";
    }
  } catch (e) {
    if (!lost && port.connected !== false) throw e;
    result = "lost";
  } finally {
    await Promise.race([port.close().catch(() => {}), sleep(1000)]);
  }
  if (result === "ready") {
    await sleep(700);        // a board that restarts goes away after a short time
    if (lost || port.connected === false) result = "lost";
  }
  port.removeEventListener("disconnect", gone);
  return result;
}

// After the change, the board has a new port. Chrome gives it with no question if the user permitted it before.
async function newPort(old) {
  for (let i = 0; i < 12; i++) {
    await sleep(500);
    const p = (await serial.getPorts()).find((x) => x !== old && x.connected !== false && x.getInfo().usbVendorId === 0x303a);
    if (p) return p;
  }
  return null;
}

// ESP Web Tools asks for a port. Give it the port that the user selected.
function install(port) {
  say("");
  const watch = new MutationObserver((list) => {
    for (const n of list.flatMap((m) => [...m.addedNodes])) {
      if (n.localName !== "ewt-install-dialog") continue;
      watch.disconnect();
      guard(n, port);
    }
  });
  watch.observe(document.body, { childList: true });
  serial.requestPort = async () => port;
  $("start").click();
  setTimeout(() => { delete serial.requestPort; }, 1000);
}

function guard(dialog, port) {
  const menu = () => dialog.shadowRoot && dialog.shadowRoot.querySelector("ew-list, ewt-page-message, ew-text-button");
  const limit = setTimeout(async () => {
    if (menu()) return;
    dialog.remove();
    document.body.style.overflow = "";
    await Promise.race([port.close().catch(() => {}), sleep(1000)]);
    say("The board does not answer. Disconnect it, connect it again, and click Connect.", "warn");
  }, START_LIMIT);
  dialog.addEventListener("closed", () => {
    clearTimeout(limit);
    const s = dialog._installState && dialog._installState.state;
    if (s === "finished") say("Disconnect the board and connect it again. Do not hold the button.", "good");
    if (s === "error") say("The installation did not complete. Disconnect the board, do the BOOT steps below, and click Connect.", "warn");
  }, { once: true });
}

async function connect() {
  let port;
  const asked = performance.now();
  try { port = await serial.requestPort({ filters: [{ usbVendorId: 0x303a }] }); }
  catch (e) {
    if (e.name !== "NotFoundError") throw e;
    // Some browsers have the function, but refuse immediately and show no list.
    if (performance.now() - asked < 300) return say(`This browser did not show a list of ports. ${BROWSERS}`, "warn");
    return say("No port selected. If the list is empty, do the BOOT steps below.", "warn");
  }
  say("The page examines the board.");
  const result = await prepare(port);
  if (result === "ready") return install(port);
  say(result === "changed" ? "The board goes into write mode." : "The board restarted.");
  const next = await newPort(port);
  if (result === "changed") {
    if (next) return install(next);
    return say("The board is now in write mode. Click Connect again, and select \u201cUSB JTAG/serial debug unit\u201d.", "good");
  }
  say("The board left write mode and started its firmware. Click Connect again, and select \u201cHostInfoStick\u201d if it is in the list. The page then does the change for you.", "warn");
}

if (!window.isSecureContext) {
  say("This page must have an HTTPS address.", "warn");
} else if (!serial) {
  say(`This browser cannot write to the board. ${BROWSERS}`, "warn");
} else {
  $("connect").disabled = false;
  $("connect").addEventListener("click", async () => {
    $("connect").disabled = true;
    try { await connect(); }
    catch (e) { say(`The port did not open. Close other programs that use the board, such as \u201cRun portable\u201d, and click Connect again. (${e.message})`, "warn"); }
    finally { $("connect").disabled = false; }
  });
}
