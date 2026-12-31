/** Token bucket: allows a short burst, then a steady rate. */
export class Limiter {
  private tokens: number
  private last: number

  constructor(private burst: number, private perSecond: number, now: number) {
    this.tokens = burst
    this.last = now
  }

  take(now: number): boolean {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.perSecond)
    this.last = now
    if (this.tokens < 1) return false
    this.tokens -= 1
    return true
  }
}
