class SixSeven {
  update(hands, now) {
    if (hands.length !== 2 || now - this.lastFrame > .4) this.anchor = null
    this.lastFrame = now
    if (hands.length !== 2) return null

    const [left, right] = hands.map(hand => hand.height)
    const side = Math.sign(left-right)
    if (Math.abs(left-right) < .19) return null

    const old = this.anchor
    if (!old || now-old.time > 1.1 || old.side !== side ||
        Math.abs(left-right) > Math.abs(old.left-old.right)) {
      this.anchor = {left,right,side,time:now}
    }
    if (!old || old.side === side || now-old.time > 1.1) return null
    if ((left-old.left)*side < .13 || (old.right-right)*side < .13) return null

    return left < right ? hands[0] : hands[1]
  }
}
