// Gas ideal en una caja con pistón
var temperatura = lab.parametro("temperatura", { nombre: "Temperatura", min: 100, max: 1000, paso: 10, valor: 300, unidad: "K", limites: [1, 5000] });
var cantidad = lab.parametro("particulas", { nombre: "Partículas", min: 10, max: 250, paso: 10, valor: 80, limites: [1, 600] });
var volumen = lab.parametro("volumen", { nombre: "Ancho de la caja", min: 2, max: 8, paso: 0.5, valor: 6, unidad: "m", limites: [1, 12] });

lab.medidor("presion", { nombre: "Presión", unidad: "u", decimales: 1 });
lab.medidor("rapidez", { nombre: "Rapidez promedio", unidad: "m/s", decimales: 2 });
lab.medidor("pv_nt", { nombre: "PV / NT", unidad: "", decimales: 3 });
lab.grafica("presion_t", { titulo: "Presión contra tiempo", x: "t (s)", y: "P (u)" });

var ALTO = 5;
var particulas = [];
var golpes = []; // [tiempo, impulso]
var tAnterior = 0;
var ultimoPunto = -1;

function rapidezTermica(T) {
  return Math.sqrt(T) * 0.12;
}

function nueva(T, ancho) {
  var ang = Math.random() * Math.PI * 2;
  var v = rapidezTermica(T) * (0.5 + Math.random());
  return { x: 0.2 + Math.random() * (ancho - 0.4), y: 0.2 + Math.random() * (ALTO - 0.4), vx: Math.cos(ang) * v, vy: Math.sin(ang) * v };
}

lab.simulacion({
  reiniciarAlCambiar: false,
  preparar: function () {
    particulas = [];
    for (var i = 0; i < cantidad.valor; i++) particulas.push(nueva(temperatura.valor, volumen.valor));
    golpes = [];
    tAnterior = temperatura.valor;
    ultimoPunto = -1;
  },
  alCambiar: function (id, valor) {
    if (id === "temperatura") {
      var f = Math.sqrt(valor / tAnterior);
      for (var i = 0; i < particulas.length; i++) {
        particulas[i].vx *= f;
        particulas[i].vy *= f;
      }
      tAnterior = valor;
    } else if (id === "particulas") {
      while (particulas.length < valor) particulas.push(nueva(temperatura.valor, volumen.valor));
      particulas.length = Math.min(particulas.length, valor);
    } else if (id === "volumen") {
      for (var j = 0; j < particulas.length; j++) if (particulas[j].x > valor - 0.05) particulas[j].x = valor - 0.05;
    }
    golpes = [];
  },
  paso: function (dt, t) {
    var ancho = volumen.valor;
    for (var i = 0; i < particulas.length; i++) {
      var p = particulas[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < 0) {
        p.x = -p.x;
        p.vx = -p.vx;
        golpes.push([t, 2 * Math.abs(p.vx)]);
      } else if (p.x > ancho) {
        p.x = 2 * ancho - p.x;
        p.vx = -p.vx;
        golpes.push([t, 2 * Math.abs(p.vx)]);
      }
      if (p.y < 0) {
        p.y = -p.y;
        p.vy = -p.vy;
        golpes.push([t, 2 * Math.abs(p.vy)]);
      } else if (p.y > ALTO) {
        p.y = 2 * ALTO - p.y;
        p.vy = -p.vy;
        golpes.push([t, 2 * Math.abs(p.vy)]);
      }
    }
    // Presión con el impulso del último segundo
    while (golpes.length && t - golpes[0][0] > 1) golpes.shift();
    var impulso = 0;
    for (var k = 0; k < golpes.length; k++) impulso += golpes[k][1];
    var ventana = Math.min(1, Math.max(t, 0.05));
    var presion = (impulso / ventana / (2 * (ancho + ALTO))) * 10;
    var suma = 0;
    for (var m = 0; m < particulas.length; m++) suma += Math.hypot(particulas[m].vx, particulas[m].vy);
    lab.medir("presion", t > 0.5 ? presion : null);
    lab.medir("rapidez", suma / Math.max(1, particulas.length));
    lab.medir("pv_nt", t > 0.5 ? (presion * ancho * ALTO) / (particulas.length * temperatura.valor) : null);
    if (t > 0.5 && t - ultimoPunto >= 0.1) {
      ultimoPunto = t;
      lab.punto("presion_t", t, presion);
    }
  },
  dibujar: function (d) {
    d.mundo(-0.5, 9, -0.5, ALTO + 0.5, { ejes: false });
    d.limpiar();
    var ancho = volumen.valor;
    d.rect(0, 0, 8.5, ALTO, { color: "ninguno", relleno: "#f3f6f8" });
    d.rect(0, 0, ancho, ALTO, { color: "tinta", grosor: 3, relleno: "#ffffff" });
    // Pistón
    d.rect(ancho, -0.2, 0.25, ALTO + 0.4, { relleno: "#94a3b8", color: "tinta" });
    d.linea(ancho + 0.25, ALTO / 2, 8.8, ALTO / 2, { color: "tinta", grosor: 4 });
    var vRef = rapidezTermica(300);
    // Radio en metros, para que ninguna se dibuje encima de la pared
    var rm = 6.5 / d.escala(1);
    for (var i = 0; i < particulas.length; i++) {
      var p = particulas[i];
      var v = Math.hypot(p.vx, p.vy) / (vRef * 2.2);
      var r = Math.round(40 + Math.min(1, v) * 200);
      var b = Math.round(230 - Math.min(1, v) * 190);
      var cx = Math.min(ancho - rm, Math.max(rm, p.x));
      var cy = Math.min(ALTO - rm, Math.max(rm, p.y));
      d.circulo(cx, cy, 5, { pixeles: true, relleno: "rgb(" + r + ",80," + b + ")", color: "ninguno" });
    }
    d.texto(0.1, ALTO + 0.3, "Azul: lentas, rojo: rápidas. Arrastra el pistón", { color: "suave", tamano: 12 });
  },
  // Arrastrar el pistón cambia el volumen
  tocar: {
    inicio: function (px) {
      if (Math.abs(px - volumen.valor) > 0.6) return false;
    },
    mover: function (px) {
      lab.fijar("volumen", Math.round(Math.min(8, Math.max(2, px)) * 2) / 2);
    },
  },
});
