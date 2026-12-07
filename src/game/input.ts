export interface InputIntents {
  hover(x: number, y: number): void;
  leave(): void;
  tap(x: number, y: number, touch: boolean): void;
  cancel(): void;
  /** secondary: right/middle/shift drag or two fingers. */
  pan(dx: number, dy: number, secondary: boolean): void;
  /** While true, the right button drags the view instead of cancelling. */
  freeLook(): boolean;
  /** While true, dragging with the main button or one finger draws instead of moving the view. */
  painting(): boolean;
  paintStart(x: number, y: number, touch: boolean): void;
  paintMove(x: number, y: number): void;
  paintEnd(x: number, y: number, touch: boolean): void;
  paintCancel(): void;
  zoom(factor: number, x: number, y: number): void;
  key(code: string, event: KeyboardEvent): void;
  /** A finger held still on the field. Return true when it did something (the release is then not a tap). */
  hold?(x: number, y: number): boolean;
}

const DRAG_THRESHOLD = 9;
/** How long a finger rests before it counts as a hold, in ms. */
const HOLD_MS = 450;

/** Pointer (mouse, pen, touch incl. pinch) and keyboard to game intents. */
export class Input {
  private readonly pointers = new Map<number, {
    x: number; y: number; startX: number; startY: number; secondary: boolean;
    /** Drawing a wall run. */
    paint: boolean;
    /** A right button that cancels the tool if released without dragging. */
    menu: boolean;
    /** The hold fired and did something: releasing is not a tap. */
    held: boolean;
    timer: ReturnType<typeof setTimeout> | null;
  }>();
  private dragging = false;
  private pinched = false;
  private pinchDistance = 0;
  private readonly abort = new AbortController();

  /** A finger or button is down on the field. */
  get pressed(): boolean { return this.pointers.size > 0; }

  constructor(canvas: HTMLCanvasElement, intents: InputIntents) {
    const options = { signal: this.abort.signal };
    const local = (e: { clientX: number; clientY: number }) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    canvas.addEventListener('pointerdown', (e) => {
      const menu = e.button === 2 && !intents.freeLook();
      // With the wall in hand the right button also moves the view, so it only cancels on a plain click.
      if (menu && !intents.painting()) { intents.cancel(); return; }
      const p = local(e);
      const secondary = e.button === 1 || e.button === 2 || e.shiftKey;
      const paint = !secondary && this.pointers.size === 0 && !intents.freeLook() && intents.painting();
      const entry = { ...p, startX: p.x, startY: p.y, secondary, paint, menu, held: false, timer: null as ReturnType<typeof setTimeout> | null };
      this.pointers.set(e.pointerId, entry);
      // A resting finger (not a mouse) can act as a long press, unless it turns into a drag, a pinch or a drawn wall.
      if (e.pointerType !== 'mouse' && !secondary && !paint && this.pointers.size === 1 && intents.hold) {
        entry.timer = setTimeout(() => {
          entry.timer = null;
          if (this.pointers.get(e.pointerId) !== entry || this.dragging || this.pinched || this.pointers.size !== 1) return;
          entry.held = !!intents.hold!(entry.x, entry.y);
        }, HOLD_MS);
      }
      try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
      if (this.pointers.size === 1) { this.dragging = false; this.pinched = false; if (e.pointerType === 'mouse') intents.hover(p.x, p.y); }
      if (paint) intents.paintStart(p.x, p.y, e.pointerType !== 'mouse');
      if (this.pointers.size === 2) {
        this.pinched = true;
        this.pinchDistance = this.spread();
        for (const other of this.pointers.values()) this.stopHold(other);
        // A second finger means the view is being moved, not a wall drawn.
        for (const other of this.pointers.values()) if (other.paint) { other.paint = false; intents.paintCancel(); }
      }
    }, options);

    canvas.addEventListener('pointermove', (e) => {
      const p = local(e);
      const held = this.pointers.get(e.pointerId);
      if (!held) { if (e.pointerType === 'mouse') intents.hover(p.x, p.y); return; }
      const dx = p.x - held.x, dy = p.y - held.y;
      held.x = p.x; held.y = p.y;
      if (this.pointers.size >= 2) {
        const distance = this.spread();
        const [a, b] = [...this.pointers.values()];
        if (this.pinchDistance > 0) intents.zoom(distance / this.pinchDistance, (a.x + b.x) / 2, (a.y + b.y) / 2);
        this.pinchDistance = distance;
        intents.pan(dx / 2, dy / 2, true);
        return;
      }
      if (held.paint) { intents.paintMove(p.x, p.y); return; }
      if (!this.dragging && Math.hypot(p.x - held.startX, p.y - held.startY) > DRAG_THRESHOLD) { this.dragging = true; this.stopHold(held); }
      if (this.dragging) intents.pan(dx, dy, held.secondary);
      else if (e.pointerType === 'mouse') intents.hover(p.x, p.y);
    }, options);

    const release = (e: PointerEvent, cancelled: boolean) => {
      const held = this.pointers.get(e.pointerId);
      if (!held) return;
      this.pointers.delete(e.pointerId);
      this.stopHold(held);
      const p = local(e);
      if (held.paint) {
        if (cancelled) intents.paintCancel();
        else intents.paintEnd(p.x, p.y, e.pointerType !== 'mouse');
        return;
      }
      if (this.pointers.size === 0 && !cancelled && !this.dragging && !this.pinched && !held.held) {
        if (held.menu) intents.cancel();
        else intents.tap(p.x, p.y, e.pointerType !== 'mouse');
      }
    };
    canvas.addEventListener('pointerup', (e) => release(e, false), options);
    canvas.addEventListener('pointercancel', (e) => release(e, true), options);
    canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') intents.leave(); }, options);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = local(e);
      intents.zoom(Math.exp(-e.deltaY * 0.0012), p.x, p.y);
    }, { ...options, passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      intents.key(e.code, e);
    }, options);
  }

  private stopHold(entry: { timer: ReturnType<typeof setTimeout> | null }): void {
    if (entry.timer !== null) { clearTimeout(entry.timer); entry.timer = null; }
  }

  private spread(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  dispose(): void {
    for (const entry of this.pointers.values()) this.stopHold(entry);
    this.abort.abort();
  }
}
