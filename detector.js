class Detector {
  constructor(gesture = null) { this.gesture = gesture }

  previous = new Map()
  history = []
  count = 0
  best = 0

  update(points, w, h, now, threshold) {
    const hands = []
    let peak = 0
    for (const [name, wrist, shoulder, color] of [
      ['LEFT',15,11,'#50f582'], ['RIGHT',16,12,'#fa8cff']
    ]) {
      if (![11,12,wrist].every(i => points?.[i]?.visibility >= .55)) {
        this.previous.delete(name)
        continue
      }
      const dx = (i,j) => (points[j].x-points[i].x)*w
      const dy = (i,j) => (points[i].y-points[j].y)*h
      const span = Math.hypot(dx(11,12),dy(11,12))
      if (span < 25) {
        this.previous.delete(name)
        continue
      }
      const u = dx(wrist,shoulder)/span
      const v = dy(wrist,shoulder)/span
      const old = this.previous.get(name)
      const dt = now - old?.now
      let speed = 0
      if (dt > 0 && dt < .3) {
        const raw = Math.hypot(u-old.u,v-old.v)/dt
        speed = old.speed + (1-Math.exp(-dt/.06))*(raw-old.speed)
      }
      let armed = speed < threshold*.55 || old?.armed
      const hit = Boolean(!this.gesture && armed && speed >= threshold)
      if (hit) {
        armed = false
        this.count++
        console.log('HUSS!',name,speed.toFixed(2),'shoulder widths/s')
      }
      this.previous.set(name,{u,v,now,speed,armed})
      peak = Math.max(peak,speed)
      hands.push({name,color,speed,hit,height:v})
    }
    const raisedHand = this.gesture?.update(hands,now)
    if (raisedHand) {
      this.count++
      raisedHand.hit = true
    }
    this.best = Math.max(this.best,peak)
    this.history.push(peak)
    if (this.history.length > 120) this.history.shift()
    return hands
  }
}
if (typeof module !== 'undefined') module.exports = Detector
