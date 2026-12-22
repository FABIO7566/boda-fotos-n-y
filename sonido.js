// Sonidos creados en el teléfono (sin archivos). El navegador solo los permite después de un toque.
const Sonido = (() => {
  const Audio = window.AudioContext || window.webkitAudioContext;
  let ctx, salida, sala;
  function iniciar() {
    if (!Audio) return false;
    ctx = ctx || new Audio();
    ctx.resume();
    parar();
    salida = ctx.createGain();
    salida.gain.value = .8;
    salida.connect(ctx.destination);
    // Eco suave de salón
    const eco = ctx.createDelay(), vuelta = ctx.createGain(), filtro = ctx.createBiquadFilter();
    eco.delayTime.value = .23;
    vuelta.gain.value = .32;
    filtro.frequency.value = 2600;
    sala = ctx.createGain();
    sala.connect(eco).connect(filtro).connect(vuelta).connect(eco);
    filtro.connect(salida);
    return true;
  }
  function parar() { if (salida) salida.disconnect(); salida = null; }
  // Nota de cajita de música: tono principal y dos armónicos que se apagan antes
  function nota(cuando, f, volumen = .16) {
    const t = ctx.currentTime + cuando;
    [[1, 1, 1.8], [2, .25, .9], [3, .08, .4]].forEach(([veces, fuerza, dura]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f * veces;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(volumen * fuerza, t + .008);
      g.gain.exponentialRampToValueAtTime(.0001, t + dura);
      o.connect(g);
      g.connect(salida);
      g.connect(sala);
      o.start(t);
      o.stop(t + dura);
    });
  }
  // Obturador: un "cha-chac" de ruido filtrado, grave y corto
  function clic(cuando) {
    [[0, 3200, .5], [.075, 1800, .7]].forEach(([extra, f, fuerza]) => {
      const n = Math.floor(ctx.sampleRate * .045), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
      const s = ctx.createBufferSource(), banda = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = b;
      banda.type = "bandpass";
      banda.frequency.value = f;
      banda.Q.value = .9;
      g.gain.value = fuerza;
      s.connect(banda).connect(g).connect(salida);
      s.start(ctx.currentTime + cuando + extra);
    });
  }
  // Notas en hertz
  const DO = 523.25, MI = 659.25, SOL = 783.99, LA = 880, SI = 987.77, DO2 = 1046.5, RE2 = 1174.66, MI2 = 1318.51, SOL2 = 1567.98;
  const melodia = (inicio, paso, notas, volumen) => notas.forEach((f, i) => nota(inicio + i * paso, f, volumen));
  return {
    parar,
    intro() {
      if (!iniciar()) return;
      [.2, .85, 1.75].forEach(clic);
      // Melodía propia, suave, mientras pasan las frases
      melodia(2.5, .55, [MI, SOL, DO2, SI, SOL, LA, DO2, MI2, RE2, SI, DO2, SOL], .09);
      melodia(9.5, .3, [SOL, DO2, MI2, SOL2], .12);
      [DO, MI, SOL, DO2, MI2].forEach((f, i) => nota(11.8 + i * .07, f, .11));
    },
    globo() {
      if (!iniciar()) return;
      melodia(.1, .27, [DO, MI, SOL, DO2, MI, SOL, DO2, MI2, SOL, DO2, MI2, SOL2], .09);
      [DO2, MI2, SOL2].forEach(f => nota(3.45, f, .1));
      clic(4.6);
    },
    cortar() { parar(); }
  };
})();
