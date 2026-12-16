// Tiro parabólico, con o sin aire
var v0 = lab.parametro("v0", { nombre: "Velocidad inicial", min: 5, max: 40, paso: 1, valor: 20, unidad: "m/s", limites: [0.5, 200] });
var angulo = lab.parametro("angulo", { nombre: "Ángulo", min: 5, max: 85, paso: 1, valor: 45, unidad: "°", limites: [1, 89] });
var planeta = lab.parametro("planeta", { nombre: "Gravedad de", opciones: ["Tierra", "Luna", "Marte"], valor: "Tierra" });
var aire = lab.parametro("aire", { nombre: "Resistencia del aire", interruptor: true, valor: false, ideal: false, real: true });
var prediccion = lab.parametro("prediccion", { nombre: "Tu predicción del alcance", min: 0, max: 1000, paso: 1, valor: 30, unidad: "m", limites: [0, 10000] });
var mira = lab.parametro("mira", { nombre: "Ver toda la trayectoria antes de lanzar", interruptor: true, valor: false });

lab.medidor("alcance", { nombre: "Alcance", unidad: "m", decimales: 1 });
lab.medidor("altura", { nombre: "Altura máxima", unidad: "m", decimales: 1 });
lab.medidor("vuelo", { nombre: "Tiempo de vuelo", unidad: "s", decimales: 2 });
lab.medidor("diferencia", { nombre: "Diferencia con tu predicción", unidad: "m", decimales: 1 });
lab.grafica("altura_t", { titulo: "Altura contra tiempo", x: "t (s)", y: "y (m)" });

var GRAVEDAD = { Tierra: 9.81, Luna: 1.62, Marte: 3.71 };
var x, y, vx, vy, camino, marcas, hmax, cima, volando, ultimoPunto, siguienteMarca;
var anteriores = []; // marcas de tiros pasados
var vista = null; // vista fija al arrastrar
var pxPorMetro = 10;
var arrastre = null; // "apuntar" o "bandera"
var senalada = null; // marca bajo el mouse

lab.boton("borrar", {
  nombre: "Borrar trayectorias",
  accion: function () {
    anteriores = [];
  },
});

// Aceleración, con arrastre si hay aire
function aceleracion(vxa, vya, g) {
  var ax = 0;
  var ay = -g;
  if (aire.valor) {
    var k = 0.015;
    var v = Math.hypot(vxa, vya);
    ax -= k * v * vxa;
    ay -= k * v * vya;
  }
  return [ax, ay];
}

// Trayectoria prevista para la mira
function trayectoria(hasta) {
  var g = GRAVEDAD[planeta.valor];
  var a = (angulo.valor * Math.PI) / 180;
  var qx = 0, qy = 0, ux = v0.valor * Math.cos(a), uy = v0.valor * Math.sin(a);
  var puntos = [[0, 0]];
  var h = 1 / 60;
  for (var i = 1; i * h <= hasta; i++) {
    var ac = aceleracion(ux, uy, g);
    var ya = qy;
    var xa = qx;
    qx += ux * h + 0.5 * ac[0] * h * h;
    qy += uy * h + 0.5 * ac[1] * h * h;
    ux += ac[0] * h;
    uy += ac[1] * h;
    if (qy <= 0) {
      puntos.push([xa + ((qx - xa) * ya) / (ya - qy), 0]);
      break;
    }
    puntos.push([qx, qy]);
  }
  return puntos;
}

lab.simulacion({
  esperarInicio: true,
  textoInicio: "Lanzar",
  preparar: function () {
    var a = (angulo.valor * Math.PI) / 180;
    x = 0;
    y = 0;
    vx = v0.valor * Math.cos(a);
    vy = v0.valor * Math.sin(a);
    camino = [[0, 0]];
    marcas = [{ x: 0, y: 0, t: 0 }];
    siguienteMarca = 0.1;
    hmax = 0;
    cima = null;
    volando = true;
    ultimoPunto = -1;
  },
  paso: function (dt, t) {
    if (!volando) return false;
    var g = GRAVEDAD[planeta.valor];
    var ac = aceleracion(vx, vy, g);
    // Verlet de velocidad
    var xa = x;
    var ya = y;
    var vya = vy;
    x += vx * dt + 0.5 * ac[0] * dt * dt;
    y += vy * dt + 0.5 * ac[1] * dt * dt;
    vx += ac[0] * dt;
    vy += ac[1] * dt;
    if (y > hmax) hmax = y;
    if (vya > 0 && vy <= 0) cima = { x: x, y: y, t: t + dt };
    lab.medir("altura", hmax);
    // Una marca cada 0.1 s
    while (t + dt >= siguienteMarca - 1e-9 && y > 0) {
      marcas.push({ x: x, y: y, t: siguienteMarca });
      siguienteMarca += 0.1;
    }
    if (t - ultimoPunto >= 0.04) {
      ultimoPunto = t;
      camino.push([x, Math.max(0, y)]);
      lab.punto("altura_t", t, Math.max(0, y));
    }
    if (y <= 0 && t > 0.02) {
      // Dónde tocó el suelo
      var f = ya / (ya - y);
      x = xa + (x - xa) * f;
      y = 0;
      volando = false;
      camino.push([x, 0]);
      marcas.push({ x: x, y: 0, t: t + f * dt });
      lab.medir("alcance", x);
      lab.medir("vuelo", t + f * dt);
      lab.medir("diferencia", x - prediccion.valor);
      anteriores.push(marcas.slice());
      if (anteriores.length > 4) anteriores.shift();
      return false;
    }
  },
  dibujar: function (d) {
    var g = GRAVEDAD[planeta.valor];
    var a = (angulo.valor * Math.PI) / 180;
    // Escala para que quepa todo
    var alcance = (v0.valor * v0.valor * Math.sin(2 * a)) / g;
    var altura = Math.pow(v0.valor * Math.sin(a), 2) / (2 * g);
    // La bandera agranda la vista solo hasta cierto punto
    var bandera = Math.min(prediccion.valor, Math.max(10, alcance) * 2.5);
    if (!lab.arrastrando || !vista) vista = [Math.max(10, alcance * 1.12, bandera * 1.08), Math.max(5, altura * 1.35)];
    d.mundo(0, vista[0], 0, vista[1]);
    pxPorMetro = d.escala(1);
    d.limpiar("cielo");
    d.ejes({ x: "x (m)", y: "y (m)" });
    var paso = 1 / pxPorMetro; // un pixel en metros

    // Tiros anteriores
    for (var i = 0; i < anteriores.length; i++) {
      var viejo = anteriores[i];
      for (var j = 0; j < viejo.length; j++) d.circulo(viejo[j].x, viejo[j].y, 2.5, { pixeles: true, relleno: "rgba(20,38,47,0.25)", color: "ninguno" });
    }

    // Bandera de la predicción; si quedó fuera de la vista, se pone en la orilla con su valor
    var fuera = prediccion.valor > vista[0] - 22 * paso;
    var px0 = Math.min(prediccion.valor, vista[0] - 22 * paso);
    var nombreBandera = "Tu predicción";
    var rotulo = fuera ? nombreBandera + ": " + Math.round(prediccion.valor) + " m" : nombreBandera;
    d.linea(px0, 0, px0, 34 * paso, { color: "morado", grosor: 2 });
    d.poligono([[px0, 34 * paso], [px0 + 20 * paso, 28 * paso], [px0, 22 * paso]], { relleno: "morado", color: "morado" });
    // La etiqueta va arriba de la bandera, lejos del cañón, con fondo para que se lea sobre la trayectoria
    var c = d.ctx;
    var xRotulo = Math.max(px0, 70 * paso);
    c.save();
    c.font = "600 12px system-ui, sans-serif";
    var anchoEtiqueta = c.measureText(rotulo).width + 12;
    var izqEtiqueta = Math.min(d.px(xRotulo) - anchoEtiqueta / 2, d.ancho - anchoEtiqueta - 6);
    c.fillStyle = "rgba(235, 243, 250, 0.9)";
    c.fillRect(izqEtiqueta, d.py(34 * paso) - 27, anchoEtiqueta, 18);
    c.restore();
    d.texto((izqEtiqueta + anchoEtiqueta / 2 - d.px(0)) * paso, 34 * paso + 18 * paso, rotulo, { color: "morado", tamano: 12, alinear: "centro", negritas: true });

    if (lab.esperando) {
      // Mira: solo el arranque, salvo que pidan toda
      d.puntitos(trayectoria(mira.valor ? 120 : 0.35), { color: "tinta", separacion: 15, radio: 4 });
      d.texto(vista[0] * 0.5, vista[1] * 0.93, "Arrastra para apuntar. Mueve la bandera a donde crees que cae.", { color: "suave", tamano: 13, alinear: "centro" });
    }

    // Tiro actual
    d.trazo(camino, { color: "azul", grosor: 2 });
    for (var k = 1; k < marcas.length; k++) d.circulo(marcas[k].x, marcas[k].y, 3.5, { pixeles: true, relleno: "#ffffff", color: "tinta", grosor: 1.5 });
    if (cima) {
      d.circulo(cima.x, cima.y, 5, { pixeles: true, relleno: "verde", color: "tinta", grosor: 1.5 });
    }

    // Cañón
    c.save();
    c.translate(d.px(0), d.py(0));
    c.rotate(-a);
    c.fillStyle = "#14262f";
    c.fillRect(-6, -7, 38, 14);
    c.restore();

    d.circulo(x, y, 8, { pixeles: true, relleno: "naranja", color: "tinta" });
    if (lab.esperando) {
      // Junto al piso si apunta alto; arriba de la mira si apunta bajo
      var etiqueta = Math.round(v0.valor) + " m/s, " + Math.round(angulo.valor) + "°";
      var alto = angulo.valor > 30 ? 16 : Math.tan(a) * 160 + 20;
      d.texto(52 * paso, alto * paso, etiqueta, { color: "tinta", tamano: 13, negritas: true });
    }
    if (volando && !lab.esperando) {
      var s = vista[0] / 12 / 20; // vectores a escala visible
      d.flecha(x, y, vx * s, 0, { color: "rojo", etiqueta: "vx" });
      d.flecha(x, y, 0, vy * s, { color: "verde", etiqueta: "vy" });
      d.flecha(x, y, vx * s, vy * s, { color: "azul", etiqueta: "v" });
    }

    // Valores de la marca bajo el mouse
    if (senalada) {
      var texto = "t = " + senalada.t.toFixed(1) + " s   x = " + senalada.x.toFixed(1) + " m   y = " + senalada.y.toFixed(1) + " m";
      c.save();
      c.font = "600 12px system-ui, sans-serif";
      var w = c.measureText(texto).width + 16;
      var bx = Math.min(d.ancho - w - 8, d.px(senalada.x) + 10);
      var by = Math.max(8, d.py(senalada.y) - 34);
      c.fillStyle = "#14262f";
      c.fillRect(bx, by, w, 24);
      c.fillStyle = "#ffffff";
      c.textBaseline = "middle";
      c.fillText(texto, bx + 8, by + 12);
      c.restore();
      d.circulo(senalada.x, senalada.y, 6, { pixeles: true, color: "naranja", grosor: 2.5 });
    }
  },
  // Arrastrar: la bandera sobre el piso, en otro lado apunta
  tocar: {
    inicio: function (px, py) {
      var cerca = 24 / pxPorMetro;
      arrastre = Math.abs(px - prediccion.valor) < cerca && py < 40 / pxPorMetro ? "bandera" : "apuntar";
      this.mover(px, py);
    },
    mover: function (px, py) {
      if (arrastre === "bandera") {
        lab.fijar("prediccion", Math.round(Math.max(0, px)));
        return;
      }
      var ang = (Math.atan2(Math.max(0, py), Math.max(0.001, px)) * 180) / Math.PI;
      var distPx = Math.hypot(px, py) * pxPorMetro;
      lab.fijar("angulo", Math.round(Math.min(85, Math.max(5, ang))));
      lab.fijar("v0", Math.round(Math.min(40, Math.max(5, distPx / 7))));
    },
    fin: function () {
      arrastre = null;
    },
    sobre: function (px, py) {
      senalada = null;
      if (px === null) return;
      var mejor = 9 / pxPorMetro;
      for (var k = 0; k < marcas.length; k++) {
        var dd = Math.hypot(marcas[k].x - px, marcas[k].y - py);
        if (dd < mejor) {
          mejor = dd;
          senalada = marcas[k];
        }
      }
    },
  },
});
