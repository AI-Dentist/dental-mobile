import { fetchMisCitas, fetchMisCuotas, CitaPaciente, CuotaPaciente } from './patientApi';
import { scheduleLocalNotification, hapticFeedback } from '../native/resources';

export interface LiveEvent {
  id: string;
  at: string;
  title: string;
  body: string;
}

type Listener = (events: LiveEvent[]) => void;

/**
 * Near-real-time sync: polls the patient's own data through the gateway and raises a native
 * notification (banner + sound + vibration) the moment something changes on the server
 * (appointment created / rescheduled / cancelled, installment paid or becoming overdue).
 * No payload is trusted from the notification itself; the app always re-reads from the API.
 */
export class LiveSync {
  private timer: ReturnType<typeof setInterval> | null = null;
  private citas: Map<string, string> | null = null;
  private cuotas: Map<string, string> | null = null;
  private events: LiveEvent[] = [];
  private listeners = new Set<Listener>();
  private running = false;

  constructor(private readonly intervalMs = 15000) {}

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.events);
    return () => this.listeners.delete(listener);
  }

  start(): void {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.citas = null;
    this.cuotas = null;
  }

  getEvents(): LiveEvent[] {
    return this.events;
  }

  /** Public so tests (and pull-to-refresh) can trigger one synchronization cycle. */
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const [citas, cuotas] = await Promise.all([fetchMisCitas(), fetchMisCuotas()]);
      await this.diffCitas(citas);
      await this.diffCuotas(cuotas);
    } catch {
      // transient network failure: keep previous snapshot, retry on next cycle
    } finally {
      this.running = false;
    }
  }

  private async diffCitas(current: CitaPaciente[]): Promise<void> {
    const next = new Map(current.map((c) => [c.id, `${c.estado}|${c.fechaHora}`]));
    if (this.citas) {
      for (const c of current) {
        const before = this.citas.get(c.id);
        if (before === undefined) {
          await this.emit('Nueva cita', `Cita registrada para ${c.fechaHora}`);
        } else if (before !== next.get(c.id)) {
          await this.emit('Tu cita cambió', `Estado: ${c.estado} · ${c.fechaHora}`);
        }
      }
    }
    this.citas = next;
  }

  private async diffCuotas(current: CuotaPaciente[]): Promise<void> {
    const next = new Map(current.map((q) => [q.id, q.estado]));
    if (this.cuotas) {
      for (const q of current) {
        const before = this.cuotas.get(q.id);
        if (before !== undefined && before !== q.estado) {
          const paid = q.estado === 'PAGADA';
          await this.emit(
            paid ? 'Pago confirmado' : 'Cuota actualizada',
            `Cuota ${q.numeroCuota}: ${q.estado}`
          );
        } else if (before === undefined) {
          await this.emit('Nueva cuota', `Cuota ${q.numeroCuota} por Bs ${q.montoCuotaBs}`);
        }
      }
    }
    this.cuotas = next;
  }

  private async emit(title: string, body: string): Promise<void> {
    const event: LiveEvent = { id: `${Date.now()}-${this.events.length}`, at: new Date().toISOString(), title, body };
    this.events = [event, ...this.events].slice(0, 50);
    hapticFeedback('alert');
    try {
      await scheduleLocalNotification(title, body, 1);
    } catch {
      // permission denied: the in-app inbox still shows the event
    }
    this.listeners.forEach((l) => l(this.events));
  }
}

export const liveSync = new LiveSync();
