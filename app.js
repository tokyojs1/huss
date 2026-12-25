const get = selector => document.querySelector(selector)
const canvas = get('canvas'), ctx = canvas.getContext('2d')
const video = get('video'), camera = get('select'), button = get('footer button')
const statusText = get('p'), threshold = get('input')
let detector, pose, running = false, frameId

const effects = get('#effects')
const colors = ['#ff2525','#ffcc00','#209bff','#fff']
let mode = 'huss', audioContext, colorIndex = 0
const samples = {}, playing = new Set()
function clearEffects() {
  effects.replaceChildren()
  for (const source of playing) source.stop()
  playing.clear()
}
function resetDetector() {
  detector = new Detector(mode === '67' ? new SixSeven() : null)
  get('#count').textContent = '0'
  get('#best').textContent = '0.0'
}
for (const tab of document.querySelectorAll('[data-mode]')) {
  tab.onclick = () => {
    if (mode === tab.dataset.mode) return
    get('nav [aria-pressed=true]').setAttribute('aria-pressed','false')
    tab.setAttribute('aria-pressed','true')
    mode = tab.dataset.mode
    get('#hint').hidden = mode !== '67'
    threshold.closest('label').hidden = mode === '67'
    clearEffects()
    resetDetector()
  }
}
async function initSound() {
  audioContext ??= new AudioContext()
  await audioContext.resume()
  await Promise.all(['huss','67'].map(async key => {
    if (samples[key]) return
    const response = await fetch(key+'.wav')
    samples[key] = await audioContext.decodeAudioData(await response.arrayBuffer())
  }))
}
function showHit(result,hand) {
  const left = hand.name === 'LEFT'
  const fingers = left ? result.leftHandLandmarks : result.rightHandLandmarks
  const is67 = mode === '67'
  const point = fingers?.[9] ?? result.poseLandmarks[left ? 15 : 16]
  const scale = Math.min(canvas.clientWidth/canvas.width,canvas.clientHeight/canvas.height)
  const w = canvas.width*scale, h = canvas.height*scale
  const x = Math.max(.17,Math.min(.83,1-point.x))
  const y = Math.max(.23,Math.min(.86,point.y-.06))
  const word = document.createElement('span')
  word.className = 'hit'
  word.textContent = mode.toUpperCase()
  Object.assign(word.style,{
    color:colors[colorIndex++ % colors.length],
    fontSize:(is67 ? Math.min(w*.12,h*.20) : Math.min(w*.067,h*.13))+'px',
    left:((canvas.clientWidth-w)/2+x*w)+'px',
    top:((canvas.clientHeight-h)/2+y*h)+'px'
  })
  effects.append(word)
  const angle = Math.random()*34-17
  const frame = (offset,size,rise,opacity=1)=>({
    offset,opacity,transform:'translate(-50%,-50%) translateY('+(-rise*h)+'px) rotate('+angle+'deg) scale('+size+')'
  })
  const animation = word.animate([
    frame(0,1.55,0),frame(.14,1,.012),frame(.47,1,.055),frame(1,.96,.14,0)
  ],850)
  animation.onfinish = ()=>word.remove()
  const sample = samples[mode]
  if (sample) {
    const source = audioContext.createBufferSource()
    source.buffer = sample
    source.connect(audioContext.destination)
    playing.add(source)
    source.onended = () => playing.delete(source)
    source.start()
  }
}

function label(text,x,y,color='white',size=20) {
  ctx.font = 'bold '+size+'px Arial'
  ctx.lineWidth = 4
  ctx.strokeStyle = '#111'
  ctx.fillStyle = color
  ctx.strokeText(text,x,y)
  ctx.fillText(text,x,y)
}
function drawArm(result,{name,color,speed},w,h) {
  const side = name === 'LEFT' ? 0 : 1
  const body = result.poseLandmarks
  const fingers = side ? result.rightHandLandmarks : result.leftHandLandmarks
  const pixel = p => [(1-p.x)*w,p.y*h]
  const wrist = fingers?.[0] ?? body[15+side]
  const joints = [body[11+side],body[13+side],wrist]
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  if (joints[1]?.visibility >= .55) {
    ctx.beginPath()
    joints.forEach(p=>ctx.lineTo(...pixel(p)))
    ctx.stroke()
    for (const p of joints) {
      ctx.beginPath()
      ctx.arc(...pixel(p),5,0,Math.PI*2)
      ctx.fillStyle = '#101317'
      ctx.fill()
      ctx.stroke()
    }
  }

  const points = fingers?.length ? fingers :
    [15,17,19,21].map(i=>body[i+side]).filter(p=>p?.visibility >= .55)
  if (points.length > 1) {
    const pixels = points.map(pixel)
    const xs = pixels.map(p=>p[0]), ys = pixels.map(p=>p[1])
    const x0 = Math.min(...xs), x1 = Math.max(...xs)
    const y0 = Math.min(...ys), y1 = Math.max(...ys)
    const pad = Math.max(5,Math.max(x1-x0,y1-y0)*(fingers?.length ? .09 : .22))
    const left = Math.max(2,x0-pad), top = Math.max(2,y0-pad)
    const right = Math.min(w-2,x1+pad), bottom = Math.min(h-2,y1+pad)
    if (right>left && bottom>top) {
      ctx.strokeRect(left,top,right-left,bottom-top)
      label(name+' '+speed.toFixed(1),Math.max(0,Math.min(w-125,left)),
        top >= 28 ? top-7 : Math.min(h-6,bottom+23),color)
    }
  }
  ctx.restore()
}
function draw(result) {
  if (!running) return
  const w = canvas.width, h = canvas.height, now = performance.now()/1000
  const hands = detector.update(result.poseLandmarks,w,h,now,
    threshold.valueAsNumber > 0 ? threshold.valueAsNumber : 2.4)
  ctx.clearRect(0,0,w,h)
  for (const hand of hands) drawArm(result,hand,w,h)
  if (!hands.length || (mode === '67' && hands.length < 2)) label('أظهر كتفيك ورسغيك',16,35)
  for (const hand of hands) if (hand.hit) showHit(result,hand)
  ctx.beginPath()
  ctx.strokeStyle = '#95fac4'
  ctx.lineWidth = 3
  detector.history.forEach((s,i)=>ctx.lineTo(12+i*2,h-12-Math.min(s,10)*5))
  ctx.stroke()
  get('#count').textContent = detector.count
  get('#best').textContent = detector.best.toFixed(1)
}
function stop(message='توقّفت الكاميرا') {
  running = false
  clearEffects()
  cancelAnimationFrame(frameId)
  video.srcObject?.getTracks().forEach(t=>t.stop())
  video.hidden = true
  video.srcObject = null
  get('#fps').textContent = ''
  ctx.clearRect(0,0,canvas.width,canvas.height)
  statusText.textContent = message
  camera.disabled = false
  button.textContent = 'تشغيل الكاميرا'
}
async function processFrame() {
  if (!running) return
  try {
    await pose.send({image:video})
    if (running) frameId = requestAnimationFrame(processFrame)
  } catch (error) {
    console.error(error)
    stop('تعذّر تشغيل تتبّع الحركة. تأكد من دعم المتصفح لـ WebGL.')
  }
}
async function listCameras() {
  const devices = await navigator.mediaDevices.enumerateDevices()
  const selected = video.srcObject?.getVideoTracks()[0]?.getSettings().deviceId || camera.value
  camera.length = 1
  for (const d of devices.filter(d=>d.kind==='videoinput' && d.deviceId)) {
    camera.add(new Option(d.label || 'كاميرا '+camera.length,d.deviceId))
  }
  camera.value = selected
}
button.onclick = async () => {
  if (running) return stop()
  button.disabled = camera.disabled = true
  const soundReady = initSound().catch(console.warn)
  statusText.textContent = 'جارٍ تشغيل الكاميرا…'
  try {
    const constraints = {frameRate:{ideal:60}}
    if (camera.value) constraints.deviceId = {exact:camera.value}
    const stream = await navigator.mediaDevices.getUserMedia({video:constraints})
    video.srcObject = stream
    const track = stream.getVideoTracks()[0]
    track.onended = ()=>stop('انقطع اتصال الكاميرا')
    await video.play()
    listCameras().catch(console.warn)
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    ctx.direction = 'ltr'
    statusText.textContent = 'جارٍ تحميل نموذج التتبّع…'
    if (!pose) {
      pose = new Holistic({locateFile:file=>'pose/'+file})
      pose.setOptions({modelComplexity:1})
      pose.onResults(draw)
    }
    await Promise.all([pose.initialize(),soundReady])
    resetDetector()
    statusText.textContent = ''
    const fps = track.getSettings().frameRate
    get('#fps').textContent = fps ? Math.round(fps)+' FPS' : ''
    video.hidden = false
    running = true
    button.textContent = 'إيقاف الكاميرا'
    processFrame()
  } catch (error) {
    console.error(error)
    stop(video.srcObject ? 'تعذّر تحميل نموذج التتبّع' : 'تعذّر فتح الكاميرا. تحقّق من الاتصال وإذن الكاميرا.')
  } finally {
    button.disabled = false
  }
}
window.addEventListener('pagehide',()=>stop())
window.addEventListener('keydown',e=>{
  if (running && ['Escape','q'].includes(e.key)) stop()
})
listCameras().catch(console.warn)
