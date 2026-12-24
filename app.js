const $ = id => document.getElementById(id);
["novios", "fecha", "mensaje"].forEach(k => $(k).textContent = CONFIG[k]);

// El código viaja en el enlace del QR: https://.../?c=CODIGO
const codigo = new URLSearchParams(location.search).get("c") || "";
let pendientes = [];
let subiendo = false;

const FIESTA = "fiesta.webp?v=34";
const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)").matches;
// Se descargan antes, para que aparezcan al instante
addEventListener("load", () => [FIESTA].forEach(src => new Image().src = src));

// Corazones que flotan o caen; son solo adorno
function corazones(donde, cuantos) {
  if (sinMovimiento) return;
  for (let i = 0; i < cuantos; i++) {
    const c = document.createElement("span");
    c.className = "corazon";
    c.textContent = ["💚", "🤍", "💛", "💖"][i % 4];
    c.style.cssText = `left:${Math.random() * 94}%;font-size:${14 + Math.random() * 18}px;animation-delay:${Math.random() * 2}s;animation-duration:${2.5 + Math.random() * 2}s`;
    c.setAttribute("aria-hidden", "true");
    // Altura, momento y dirección distintos para que no suban en fila
    c.style.setProperty("--alto", `${Math.random() * 80}%`);
    c.style.setProperty("--retraso", `${Math.random() * .7}s`);
    c.style.setProperty("--dura", `${1 + Math.random() * .8}s`);
    c.style.setProperty("--lado", `${Math.random() * 80 - 40}px`);
    c.style.setProperty("--giro", `${Math.random() * 60 - 30}deg`);
    donde.append(c);
  }
}

// Al entrar: la portada se desvanece y aparece la pantalla de subir
$("entrar").onclick = () => {
  const cambiar = () => {
    $("bienvenida").hidden = true;
    $("subida").hidden = false;
  };
  if (sinMovimiento || !$("bienvenida").animate) return cambiar();
  $("entrar").disabled = true;
  $("bienvenida").animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" }).onfinish = cambiar;
};

const entradas = [$("camara"), $("archivos")];
const calidadNormal = () => document.querySelector("[name=calidad]:checked").value === "normal";
// ID fijo por foto: si se reintenta, el servidor no la duplica
const nueva = file => ({ file, normal: calidadNormal(), id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8) });

// Bandeja: las fotos de la cámara se juntan aquí y se envían todas al final
const MAXIMO = 20;
let bandeja = [];
function pintarBandeja() {
  const n = bandeja.length, lista = $("miniaturas");
  lista.querySelectorAll("img").forEach(i => URL.revokeObjectURL(i.src));
  lista.textContent = "";
  bandeja.forEach((foto, i) => {
    const li = document.createElement("li"), img = document.createElement("img"), quitar = document.createElement("button");
    img.src = URL.createObjectURL(foto.file);
    img.alt = `Foto ${i + 1}`;
    quitar.type = "button";
    quitar.textContent = "✕";
    quitar.setAttribute("aria-label", `Quitar foto ${i + 1}`);
    quitar.onclick = () => {
      bandeja = bandeja.filter(f => f !== foto);
      borrar(foto.id);
      pintarBandeja();
    };
    li.append(img, quitar);
    lista.append(li);
  });
  $("bandeja").hidden = !n;
  $("subida").classList.toggle("con-fotos", n > 0);
  $("faltan").textContent = n >= MAXIMO ? `Ya tienes ${n} fotos. Envíalas para tomar más.` : `Todavía no se han enviado.`;
  $("enviar-bandeja").textContent = n === 1 ? "Enviar mi foto (1)" : `Enviar mis fotos (${n})`;
  $("texto-camara").textContent = n ? "Tomar otra foto" : "Tomar una foto";
  $("camara").disabled = subiendo || n >= MAXIMO;
}
$("camara").onchange = e => {
  [...e.target.files].forEach(file => {
    const foto = { ...nueva(file), borrador: true };
    bandeja.push(foto);
    guardar(foto); // no se pierde si el teléfono recarga la página
  });
  e.target.value = "";
  pintarBandeja();
};
$("enviar-bandeja").onclick = () => {
  if (subiendo) return;
  const listas = bandeja.map(f => ({ file: f.file, id: f.id, normal: calidadNormal() }));
  bandeja = [];
  pintarBandeja();
  listas.forEach(guardar); // dejan de ser borrador
  subir(pendientes.concat(listas));
};
$("archivos").onchange = e => {
  const nuevas = [...e.target.files].map(nueva);
  e.target.value = "";
  nuevas.forEach(guardar); // quedan en el teléfono hasta que lleguen
  subir(pendientes.concat(nuevas));
};
$("reintentar").onclick = () => subir(pendientes);
window.addEventListener("beforeunload", e => { if (subiendo) e.preventDefault(); });

const aBase64 = file => new Promise((ok, mal) => {
  const r = new FileReader();
  r.onload = () => ok(r.result.split(",")[1]);
  r.onerror = () => mal(new Error("No se pudo leer la foto."));
  r.readAsDataURL(file);
});

function fallo(texto, reintentable) {
  return Object.assign(new Error(texto), { reintentable });
}

async function enviar({ file, id }) {
  if (file.size > CONFIG.maxMB * 1024 * 1024)
    throw fallo(`Una foto supera los ${CONFIG.maxMB} MB.`, false);
  // Se envía el archivo tal cual: sin redimensionar ni comprimir
  const data = await aBase64(file);
  for (let intento = 1; ; intento++) {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), 180000);
    try {
      // text/plain evita el "preflight" CORS, que Apps Script no admite
      const res = await fetch(CONFIG.urlSubida, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ codigo, id, nombre: file.name, data }),
        signal: control.signal
      });
      const json = await res.json();
      if (json.ok) return;
      if (json.error === "codigo") throw fallo("Vuelve a escanear el QR de tu mesa.", false);
      if (json.error === "tipo") throw fallo("Un archivo no es una foto compatible.", false);
      throw fallo("El servidor está ocupado.", true);
    } catch (err) {
      if (err.reintentable === false) throw err;
      if (intento === 3) throw fallo("Revisa tu conexión y reintenta.", true);
      await new Promise(r => setTimeout(r, intento * 3000 + Math.random() * 4000));
    } finally {
      clearTimeout(reloj);
    }
  }
}

const fotos = n => n === 1 ? "1 foto" : `${n} fotos`;
let velocidad = 250000; // bytes por segundo; se ajusta con cada foto enviada

function pintar(p) {
  $("porciento").textContent = `${p}%`;
  $("barra").value = p;
}
function quitarFiesta() {
  $("festejo").hidden = true;
  $("envio").querySelectorAll(".corazon").forEach(c => c.remove());
}
$("cerrar").onclick = () => {
  const ventana = $("envio");
  ventana.classList.add("fuera");
  setTimeout(() => {
    quitarFiesta();
    ventana.hidden = true;
    ventana.classList.remove("fuera");
  }, 350);
};

async function subir(lista) {
  if (subiendo || !lista.length) return;
  subiendo = true;
  // La pantalla no se apaga mientras se envía (si el teléfono lo permite)
  let despierta = null;
  const mantener = async () => {
    try {
      if (subiendo && document.visibilityState === "visible") despierta = await navigator.wakeLock.request("screen");
      if (!subiendo) despierta?.release();
    } catch {}
  };
  document.addEventListener("visibilitychange", mantener);
  mantener();
  entradas.forEach(i => { i.disabled = true; });
  quitarFiesta();
  $("envio").hidden = false;
  $("reintentar").hidden = $("cerrar").hidden = true;
  pendientes = [];
  let bien = 0, motivo = "", hecho = 0, porciento = 0;
  const total = lista.reduce((s, f) => s + f.file.size, 0) || 1;
  pintar(0);

  // De dos en dos: más rápido sin saturar el teléfono ni el servidor
  const partes = new Map(); // avance estimado, en bytes, de las fotos en camino
  const avance = () => {
    let suma = hecho;
    partes.forEach(f => suma += f());
    porciento = Math.max(porciento, Math.floor(suma / total * 100));
    pintar(porciento);
  };
  const reloj = setInterval(avance, 200);
  let siguiente = 0;
  const trabajar = async () => {
    while (siguiente < lista.length) {
      const i = siguiente++, foto = lista[i];
      if (!navigator.onLine) {
        motivo = "No hay señal.";
        pendientes.push(foto);
        continue;
      }
      $("estado").textContent = `Enviando foto ${i + 1} de ${lista.length}…`;
      $("detalle").textContent = "No cierres esta pantalla.";
      const tam = foto.file.size;
      try {
        const archivo = foto.normal ? await aligerar(foto.file) : foto.file;
        const inicio = Date.now();
        // Apps Script no informa el avance: se calcula por tiempo, máximo 95% por foto
        partes.set(i, () => {
          const espera = Math.max(archivo.size / velocidad, 1);
          return tam * 0.95 * (1 - Math.exp(-(Date.now() - inicio) / 1000 / espera));
        });
        await enviar({ file: archivo, id: foto.id });
        bien++;
        borrar(foto.id);
        velocidad = archivo.size / Math.max((Date.now() - inicio) / 1000, 0.5);
      } catch (err) {
        motivo = err.message;
        if (err.reintentable !== false) pendientes.push(foto);
        else if (!motivo.includes("QR")) borrar(foto.id);
      }
      partes.delete(i);
      hecho += tam;
    }
  };
  await Promise.all([trabajar(), trabajar()]);
  clearInterval(reloj);

  subiendo = false;
  document.removeEventListener("visibilitychange", mantener);
  despierta?.release().catch(() => {});
  entradas.forEach(i => { i.disabled = false; });
  $("camara").disabled = bandeja.length >= MAXIMO;
  const todo = bien === lista.length;
  if (todo) {
    $("festejo").src = FIESTA;
    $("festejo").hidden = false;
    corazones($("envio"), 36);
  }
  pintar(Math.round(bien / lista.length * 100)); // al final: lo que de verdad llegó
  $("estado").textContent = todo
    ? "¡Gracias! 💚"
    : `Se enviaron ${bien} de ${lista.length}`;
  $("detalle").textContent = todo
    ? `${bien === 1 ? "Se envió" : "Se enviaron"} ${fotos(bien)} a los novios.`
    : pendientes.length ? `${motivo} Tus fotos quedan en esta página y se reintentará cuando haya señal.` : motivo;
  $("reintentar").hidden = !pendientes.length;
  $("cerrar").hidden = false;
  $("cerrar").textContent = todo ? "Subir más fotos" : "Cerrar";
}

// Fotos pendientes guardadas en el teléfono: no se pierden si se cierra la página
const base = new Promise(ok => {
  try {
    const r = indexedDB.open("boda", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("fotos", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ok(null);
  } catch { ok(null); }
});
async function almacen(modo, accion) {
  const db = await base;
  if (!db) return;
  return new Promise(ok => {
    try {
      const t = db.transaction("fotos", modo), r = accion(t.objectStore("fotos"));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => ok();
    } catch { ok(); }
  });
}
function guardar(foto) { return almacen("readwrite", s => s.put(foto)); }
function borrar(id) { return almacen("readwrite", s => s.delete(id)); }

function reintentarSolo() {
  if (pendientes.length && navigator.onLine && document.visibilityState === "visible") subir(pendientes);
}
addEventListener("online", reintentarSolo);
setInterval(reintentarSolo, 30000);
almacen("readonly", s => s.getAll()).then(lista => {
  if (!lista) return;
  bandeja = lista.filter(f => f.borrador).concat(bandeja);
  if (bandeja.length) pintarBandeja();
  const porEnviar = lista.filter(f => !f.borrador);
  if (porEnviar.length && !subiendo) subir(porEnviar);
});

// Guarda la web en el teléfono para que abra con mala señal
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

// Calidad "Normal": lado mayor de 1600 px en JPG. Si el teléfono no puede, va la original
async function aligerar(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(img.naturalWidth * escala);
    lienzo.height = Math.round(img.naturalHeight * escala);
    lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise(ok => lienzo.toBlob(ok, "image/jpeg", 0.75));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], (file.name || "foto").replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

document.querySelectorAll("[name=calidad]").forEach(r => r.onchange = () => {
  const aviso = $("aviso-calidad");
  aviso.textContent = r.value === "hd"
    ? "Mejor calidad, pero tarda más y gasta más datos."
    : "Sube más rápido. Ideal si hay poca señal.";
  if (!sinMovimiento) aviso.animate([{ opacity: 0 }, { opacity: 1 }], 350);
});
