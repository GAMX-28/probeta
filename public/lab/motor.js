// Motor de Probeta: corre en el iframe y le da `lab` y `d` a la simulación
(function () {
  "use strict";
  var anfitrion = window.parent;
  var lienzo = document.getElementById("lienzo");
  var ctx = lienzo.getContext("2d");
  var dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  var parametros = {};
  var ordenParametros = [];
  var medidores = {};
  var ordenMedidores = [];
  var graficas = {};
  var ordenGraficas = [];
  var botones = {};
  var ordenBotones = [];
  var sim = null;
  var t = 0;
  var corriendo = true;
  var velocidad = 1;
  var DT = 1 / 120;
  var acumulado = 0;
  var ultimoCuadro = 0;
  var ultimoEstado = 0;
  var dibujoFallo = false;
  var listo = false;
  var probando = false; // sin dibujar durante las pruebas
  var esperando = false; // listo para lanzar
  var terminado = false; // la corrida acabó
  var corrida = 0; // contador de corridas
  var arrastrando = false;

  function enviar(m) {
    m.origen = "probeta-sim";
    anfitrion.postMessage(m, "*");
  }

  function lineaDelError(err) {
    var pila = err && err.stack ? String(err.stack) : "";
    var m = pila.match(/<anonymous>:(\d+):(\d+)/);
    return m ? Math.max(1, Number(m[1]) - 2) : null;
  }

  function reportar(donde, err) {
    enviar({
      tipo: "error",
      donde: donde,
      mensaje: String((err && err.message) || err),
      linea: lineaDelError(err),
      pila: err && err.stack ? String(err.stack).slice(0, 600) : "",
    });
  }

  window.onerror = function (msg, src, linea, col, err) {
    reportar("global", err || msg);
    return true;
  };
  window.addEventListener("unhandledrejection", function (e) {
    reportar("promesa", e.reason);
  });

  function num(v, def) {
    return typeof v === "number" && isFinite(v) ? v : def;
  }
  function limitar(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }
  // Hasta dónde se puede escribir un valor a mano
  function topeDe(op, min, max) {
    if (Array.isArray(op.limites) && op.limites.length === 2) {
      return [Math.min(num(op.limites[0], min), min), Math.max(num(op.limites[1], max), max)];
    }
    // Sin límites declarados: tres rangos más arriba y sin cruzar el cero
    var r = max - min || 1;
    return [min > 0 ? min / 10 : min === 0 ? 0 : min - 3 * r, max + 3 * r];
  }
  function valorOpcional(p, v) {
    if (v === undefined || v === null) return undefined;
    if (p.opciones) return p.opciones.indexOf(String(v)) >= 0 ? String(v) : undefined;
    if (p.interruptor) return v === true;
    return typeof v === "number" && isFinite(v) ? v : undefined;
  }

  // API para la simulación
  var lab = {
    parametro: function (id, op) {
      op = op || {};
      var opciones = Array.isArray(op.opciones) ? op.opciones.map(String) : null;
      var p = {
        id: String(id),
        nombre: String(op.nombre || id),
        unidad: op.unidad ? String(op.unidad) : "",
        min: num(op.min, 0),
        max: num(op.max, 1),
        paso: num(op.paso, 0),
        valor: opciones ? String(op.valor != null ? op.valor : opciones[0]) : num(op.valor, num(op.min, 0)),
        opciones: opciones,
        interruptor: op.interruptor === true,
        descripcion: op.descripcion ? String(op.descripcion) : "",
      };
      if (p.interruptor) p.valor = op.valor === true;
      p.tope = topeDe(op, p.min, p.max);
      p.ideal = valorOpcional(p, op.ideal);
      p.real = valorOpcional(p, op.real);
      if (!parametros[p.id]) ordenParametros.push(p.id);
      parametros[p.id] = p;
      return {
        get valor() {
          return parametros[p.id].valor;
        },
      };
    },
    valor: function (id) {
      if (!parametros[id]) throw new Error('No existe el parámetro "' + id + '"');
      return parametros[id].valor;
    },
    medidor: function (id, op) {
      op = op || {};
      if (!medidores[id]) ordenMedidores.push(String(id));
      medidores[id] = { id: String(id), nombre: String(op.nombre || id), unidad: op.unidad ? String(op.unidad) : "", decimales: Math.round(limitar(num(op.decimales, 2), 0, 6)), valor: null };
    },
    medir: function (id, v) {
      if (medidores[id]) medidores[id].valor = typeof v === "number" && isFinite(v) ? v : null;
    },
    grafica: function (id, op) {
      op = op || {};
      if (!graficas[id]) ordenGraficas.push(String(id));
      graficas[id] = { id: String(id), titulo: String(op.titulo || id), x: String(op.x || "x"), y: String(op.y || "y"), puntos: [], nuevos: [], limpia: true };
    },
    punto: function (id, x, y) {
      var g = graficas[id];
      if (!g || typeof x !== "number" || typeof y !== "number" || !isFinite(x) || !isFinite(y)) return;
      g.puntos.push([x, y]);
      g.nuevos.push([x, y]);
      if (g.puntos.length > 3000) g.puntos.splice(0, g.puntos.length - 3000);
    },
    limpiar: function (id) {
      var g = graficas[id];
      if (!g) return;
      g.puntos = [];
      g.nuevos = [];
      g.limpia = true;
    },
    boton: function (id, op) {
      op = op || {};
      if (!botones[id]) ordenBotones.push(String(id));
      botones[id] = { id: String(id), nombre: String(op.nombre || id), accion: typeof op.accion === "function" ? op.accion : function () {} };
    },
    simulacion: function (def) {
      sim = def || {};
    },
    get tiempo() {
      return t;
    },
    // true antes de lanzar
    get esperando() {
      return esperando;
    },
    get arrastrando() {
      return arrastrando;
    },
    // Cambia un control desde la simulación
    fijar: function (id, v) {
      var p = parametros[id];
      if (!p) return;
      fijarValor(p, v);
      if (typeof sim.alCambiar === "function") sim.alCambiar(p.id, p.valor);
      if (sim.reiniciarAlCambiar !== false) volverAPreparar();
      enviarEstado(true);
    },
  };

  // Dibujo
  var COLORES = {
    tinta: "#14262f",
    suave: "#7b8a92",
    azul: "#2463eb",
    rojo: "#d9342b",
    verde: "#15803d",
    naranja: "#e07a12",
    morado: "#7c3aed",
    cielo: "#e9f3fb",
    suelo: "#cdbfa6",
    fondo: "#ffffff",
  };

  var mundo = { xmin: 0, xmax: 10, ymin: 0, ymax: 10, escala: 1, ox: 0, oy: 0, margenIzq: 0, margenAbajo: 0 };

  // Lo que ya se dibujó en este cuadro, para que las etiquetas no se encimen
  var ocupado = { formas: [], textos: [] };
  function caja(x, y, w, h) {
    return { x: x, y: y, w: w, h: h };
  }
  function chocan(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  }
  function libre(c, conFormas) {
    var W = lienzo.width / dpr;
    var H = lienzo.height / dpr;
    if (c.x < 2 || c.y < 2 || c.x + c.w > W - 2 || c.y + c.h > H - 2) return false;
    for (var i = 0; i < ocupado.textos.length; i++) if (chocan(c, ocupado.textos[i])) return false;
    if (conFormas) for (var j = 0; j < ocupado.formas.length; j++) if (chocan(c, ocupado.formas[j])) return false;
    return true;
  }
  // Las formas chicas cuentan como ocupadas; los fondos grandes no
  function anotarForma(x, y, w, h) {
    var W = lienzo.width / dpr;
    var H = lienzo.height / dpr;
    if (w > 0 && h > 0 && w * h < W * H * 0.2) ocupado.formas.push(caja(x, y, w, h));
  }
  // Texto con un borde del color del fondo, se lee aunque pase sobre una línea
  // El borde solo va en letra oscura; letra clara suele ir sobre una figura de color
  function escribir(s, x, y) {
    if (!esClaro(ctx.fillStyle)) {
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = COLORES.fondo;
      ctx.strokeText(s, x, y);
      ctx.restore();
    }
    ctx.fillText(s, x, y);
  }
  function esClaro(c) {
    var m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(String(c)) || /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(String(c));
    if (!m) return false;
    var base = m[0].charAt(0) === "#" ? 16 : 10;
    var r = parseInt(m[1], base), g = parseInt(m[2], base), b = parseInt(m[3], base);
    return 0.299 * r + 0.587 * g + 0.114 * b > 170;
  }

  function px(x) {
    return mundo.ox + (x - mundo.xmin) * mundo.escalaX;
  }
  function py(y) {
    return mundo.oy - (y - mundo.ymin) * mundo.escalaY;
  }
  function mundoX(X) {
    return mundo.xmin + (X - mundo.ox) / mundo.escalaX;
  }
  function mundoY(Y) {
    return mundo.ymin + (mundo.oy - Y) / mundo.escalaY;
  }
  function color(c, def) {
    if (!c) return def;
    return COLORES[c] || c;
  }

  var d = {
    colores: COLORES,
    get ancho() {
      return lienzo.width / dpr;
    },
    get alto() {
      return lienzo.height / dpr;
    },
    get ctx() {
      return ctx;
    },
    // Qué parte del mundo se ve
    mundo: function (xmin, xmax, ymin, ymax, op) {
      op = op || {};
      var izq = op.ejes === false ? 12 : 54;
      var abajo = op.ejes === false ? 12 : 40;
      var arriba = 14;
      var der = 16;
      var w = d.ancho - izq - der;
      var h = d.alto - abajo - arriba;
      var sx = w / (xmax - xmin);
      var sy = h / (ymax - ymin);
      if (op.igual !== false) {
        var s = Math.min(sx, sy);
        sx = s;
        sy = s;
      }
      // Si sobra espacio se ve más mundo, sin deformar
      var centrar = op.centrar !== undefined ? op.centrar : op.ejes === false;
      if (centrar) {
        var sobraX = w / sx - (xmax - xmin);
        var sobraY = h / sy - (ymax - ymin);
        xmin -= sobraX / 2;
        ymin -= sobraY / 2;
      }
      mundo = {
        xmin: xmin,
        ymin: ymin,
        xmax: xmin + w / sx,
        ymax: ymin + h / sy,
        escalaX: sx,
        escalaY: sy,
        ox: izq,
        oy: arriba + h,
      };
    },
    limpiar: function (c) {
      ctx.fillStyle = color(c, COLORES.fondo);
      ctx.fillRect(0, 0, d.ancho, d.alto);
      ocupado.formas = [];
      ocupado.textos = [];
    },
    px: px,
    py: py,
    // Mundo a pixeles
    escala: function (l) {
      return l * mundo.escalaX;
    },
    linea: function (x1, y1, x2, y2, op) {
      op = op || {};
      ctx.save();
      ctx.strokeStyle = color(op.color, COLORES.tinta);
      ctx.lineWidth = num(op.grosor, 2);
      ctx.lineCap = "round";
      if (op.guion) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(px(x1), py(y1));
      ctx.lineTo(px(x2), py(y2));
      ctx.stroke();
      ctx.restore();
    },
    trazo: function (puntos, op) {
      op = op || {};
      if (!puntos || puntos.length < 2) return;
      ctx.save();
      ctx.strokeStyle = color(op.color, COLORES.tinta);
      ctx.lineWidth = num(op.grosor, 2);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      if (op.guion) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      for (var i = 0; i < puntos.length; i++) {
        var p = puntos[i];
        if (i) ctx.lineTo(px(p[0]), py(p[1]));
        else ctx.moveTo(px(p[0]), py(p[1]));
      }
      ctx.stroke();
      ctx.restore();
    },
    // Puntitos a lo largo de un camino
    puntitos: function (puntos, op) {
      op = op || {};
      if (!puntos || puntos.length < 2) return;
      var sep = num(op.separacion, 14);
      var r0 = num(op.radio, 3.5);
      ctx.save();
      ctx.fillStyle = color(op.color, COLORES.tinta);
      ctx.globalAlpha = num(op.opacidad, 0.75);
      var resto = 0;
      var dibujados = 0;
      var total = 0;
      for (var i = 1; i < puntos.length; i++) total += Math.hypot(px(puntos[i][0]) - px(puntos[i - 1][0]), py(puntos[i][1]) - py(puntos[i - 1][1]));
      var cuantos = Math.max(1, total / sep);
      for (var j = 1; j < puntos.length; j++) {
        var ax = px(puntos[j - 1][0]);
        var ay = py(puntos[j - 1][1]);
        var bx = px(puntos[j][0]);
        var by = py(puntos[j][1]);
        var largo = Math.hypot(bx - ax, by - ay);
        var pos = resto;
        while (pos <= largo) {
          var f = largo ? pos / largo : 0;
          var r = op.iguales ? r0 : r0 * (1 - 0.55 * Math.min(1, dibujados / cuantos));
          ctx.beginPath();
          ctx.arc(ax + (bx - ax) * f, ay + (by - ay) * f, Math.max(1, r), 0, Math.PI * 2);
          ctx.fill();
          dibujados++;
          pos += sep;
        }
        resto = pos - largo;
      }
      ctx.restore();
    },
    poligono: function (puntos, op) {
      op = op || {};
      if (!puntos || puntos.length < 3) return;
      ctx.save();
      ctx.beginPath();
      for (var i = 0; i < puntos.length; i++) {
        var p = puntos[i];
        if (i) ctx.lineTo(px(p[0]), py(p[1]));
        else ctx.moveTo(px(p[0]), py(p[1]));
      }
      ctx.closePath();
      if (op.relleno) {
        ctx.fillStyle = color(op.relleno);
        ctx.fill();
      }
      if (op.color !== "ninguno") {
        ctx.strokeStyle = color(op.color, COLORES.tinta);
        ctx.lineWidth = num(op.grosor, 2);
        ctx.stroke();
      }
      ctx.restore();
    },
    // r en unidades del mundo, o pixeles
    circulo: function (x, y, r, op) {
      op = op || {};
      ctx.save();
      ctx.beginPath();
      var R = Math.max(0.5, op.pixeles ? r : r * mundo.escalaX);
      if (R > 6) anotarForma(px(x) - R, py(y) - R, 2 * R, 2 * R);
      ctx.arc(px(x), py(y), R, 0, Math.PI * 2);
      if (op.relleno) {
        ctx.fillStyle = color(op.relleno);
        ctx.fill();
      }
      if (op.color !== "ninguno") {
        ctx.strokeStyle = color(op.color, COLORES.tinta);
        ctx.lineWidth = num(op.grosor, 2);
        ctx.stroke();
      }
      ctx.restore();
    },
    rect: function (x, y, w, h, op) {
      op = op || {};
      ctx.save();
      var X = px(x);
      var Y = py(y + h);
      var W = w * mundo.escalaX;
      var H = h * mundo.escalaY;
      anotarForma(Math.min(X, X + W), Math.min(Y, Y + H), Math.abs(W), Math.abs(H));
      if (op.relleno) {
        ctx.fillStyle = color(op.relleno);
        ctx.fillRect(X, Y, W, H);
      }
      if (op.color !== "ninguno") {
        ctx.strokeStyle = color(op.color, COLORES.tinta);
        ctx.lineWidth = num(op.grosor, 2);
        ctx.strokeRect(X, Y, W, H);
      }
      ctx.restore();
    },
    // Vector desde (x, y)
    flecha: function (x, y, dx, dy, op) {
      op = op || {};
      var x1 = px(x);
      var y1 = py(y);
      var x2 = px(x + dx);
      var y2 = py(y + dy);
      var largo = Math.hypot(x2 - x1, y2 - y1);
      if (largo < 1) return;
      var a = Math.atan2(y2 - y1, x2 - x1);
      var punta = Math.min(12, largo * 0.4);
      ctx.save();
      ctx.strokeStyle = ctx.fillStyle = color(op.color, COLORES.azul);
      ctx.lineWidth = num(op.grosor, 2.5);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2 - Math.cos(a) * punta * 0.6, y2 - Math.sin(a) * punta * 0.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - Math.cos(a - 0.4) * punta, y2 - Math.sin(a - 0.4) * punta);
      ctx.lineTo(x2 - Math.cos(a + 0.4) * punta, y2 - Math.sin(a + 0.4) * punta);
      ctx.closePath();
      ctx.fill();
      // Una flecha muy corta no lleva etiqueta: se encimaría con su objeto
      if (op.etiqueta && largo >= 14) {
        // Busca un lugar libre: después de la punta, a los lados del centro o antes de la cola
        ctx.font = "600 13px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        var s = String(op.etiqueta);
        var w = ctx.measureText(s).width;
        var h = 16;
        var ux = Math.cos(a);
        var uy = Math.sin(a);
        var nx = -uy;
        var ny = ux;
        var mx = (x1 + x2) / 2;
        var my = (y1 + y2) / 2;
        var lejos = function (cx, cy, dirx, diry, sep) {
          // Centro de la caja a "sep" pixeles del punto, según hacia dónde mira
          return [cx + dirx * (sep + Math.abs(dirx) * w / 2), cy + diry * (sep + Math.abs(diry) * h / 2)];
        };
        var lados = ny <= 0 ? [1, -1] : [-1, 1];
        var opciones = [
          lejos(x2, y2, ux, uy, 6),
          lejos(mx, my, nx * lados[0], ny * lados[0], 6),
          lejos(mx, my, nx * lados[1], ny * lados[1], 6),
          lejos(x1, y1, -ux, -uy, 6),
          lejos(x2, y2, nx * lados[0], ny * lados[0], 8),
        ];
        var elegida = null;
        for (var k = 0; k < opciones.length && !elegida; k++) {
          var c = caja(opciones[k][0] - w / 2, opciones[k][1] - h / 2, w, h);
          if (libre(c, true)) elegida = c;
        }
        for (var k2 = 0; k2 < opciones.length && !elegida; k2++) {
          var c2 = caja(opciones[k2][0] - w / 2, opciones[k2][1] - h / 2, w, h);
          if (libre(c2, false)) elegida = c2;
        }
        if (!elegida) elegida = caja(opciones[0][0] - w / 2, opciones[0][1] - h / 2, w, h);
        ocupado.textos.push(elegida);
        escribir(s, elegida.x, elegida.y + h / 2);
      }
      ctx.restore();
    },
    // tamano en pixeles
    texto: function (x, y, texto, op) {
      op = op || {};
      ctx.save();
      ctx.fillStyle = color(op.color, COLORES.tinta);
      ctx.font = (op.negritas ? "600 " : "") + num(op.tamano, 14) + "px system-ui, sans-serif";
      ctx.textAlign = op.alinear === "centro" ? "center" : op.alinear === "derecha" ? "right" : "left";
      ctx.textBaseline = "middle";
      // Que el texto no se salga del lienzo
      var s = String(texto);
      var w = ctx.measureText(s).width;
      var W = lienzo.width / dpr;
      // Si no cabe a lo ancho, se achica la letra
      if (w > W - 12) {
        var tam = Math.max(9, (num(op.tamano, 14) * (W - 12)) / w);
        ctx.font = (op.negritas ? "600 " : "") + tam + "px system-ui, sans-serif";
        w = ctx.measureText(s).width;
      }
      var X = px(x);
      var izq = ctx.textAlign === "center" ? X - w / 2 : ctx.textAlign === "right" ? X - w : X;
      if (w < W - 11) {
        if (izq < 6) X += 6 - izq;
        else if (izq + w > W - 6) X -= izq + w - (W - 6);
      }
      // Si choca con otra etiqueta, se mueve arriba o abajo
      var alto = num(op.tamano, 14) + 4;
      var Y = py(y);
      var desde = function (xx) {
        return ctx.textAlign === "center" ? xx - w / 2 : ctx.textAlign === "right" ? xx - w : xx;
      };
      var pruebas = [0, -alto, alto, -2 * alto, 2 * alto];
      var dy = 0;
      for (var k = 0; k < pruebas.length; k++) {
        var c = caja(desde(X), Y + pruebas[k] - alto / 2, w, alto);
        var hay = false;
        for (var m = 0; m < ocupado.textos.length; m++) if (chocan(c, ocupado.textos[m])) hay = true;
        var H = lienzo.height / dpr;
        if (!hay && c.y >= 0 && c.y + c.h <= H) {
          dy = pruebas[k];
          break;
        }
      }
      ocupado.textos.push(caja(desde(X), Y + dy - alto / 2, w, alto));
      escribir(s, X, Y + dy);
      ctx.restore();
    },
    // Resorte
    resorte: function (x1, y1, x2, y2, op) {
      op = op || {};
      var vueltas = num(op.vueltas, 10);
      var ancho = num(op.ancho, 0.25);
      var dx = x2 - x1;
      var dy = y2 - y1;
      var L = Math.hypot(dx, dy) || 1e-9;
      var ux = dx / L;
      var uy = dy / L;
      var nx = -uy;
      var ny = ux;
      var pts = [[x1, y1]];
      var n = vueltas * 2;
      for (var i = 1; i < n; i++) {
        var f = i / n;
        var s = i % 2 ? 1 : -1;
        pts.push([x1 + dx * f + nx * ancho * s, y1 + dy * f + ny * ancho * s]);
      }
      pts.push([x2, y2]);
      d.trazo(pts, { color: op.color || "suave", grosor: op.grosor || 2 });
    },
    // Ejes y cuadrícula
    ejes: function (op) {
      op = op || {};
      var paso = function (rango) {
        var bruto = rango / 8;
        var p = Math.pow(10, Math.floor(Math.log10(bruto)));
        var f = bruto / p;
        return (f > 5 ? 10 : f > 2 ? 5 : f > 1 ? 2 : 1) * p;
      };
      var px0 = paso(mundo.xmax - mundo.xmin);
      var py0 = paso(mundo.ymax - mundo.ymin);
      ctx.save();
      ctx.font = "12px system-ui, sans-serif";
      ctx.fillStyle = COLORES.suave;
      ctx.strokeStyle = "rgba(20, 38, 47, 0.07)";
      ctx.lineWidth = 1;
      var x;
      var y;
      for (x = Math.ceil(mundo.xmin / px0) * px0; x <= mundo.xmax + 1e-9; x += px0) {
        if (op.cuadricula !== false) {
          ctx.beginPath();
          ctx.moveTo(px(x), py(mundo.ymin));
          ctx.lineTo(px(x), py(mundo.ymax));
          ctx.stroke();
        }
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(String(Math.round(x * 1000) / 1000), px(x), py(mundo.ymin) + 6);
      }
      for (y = Math.ceil(mundo.ymin / py0) * py0; y <= mundo.ymax + 1e-9; y += py0) {
        if (op.cuadricula !== false) {
          ctx.beginPath();
          ctx.moveTo(px(mundo.xmin), py(y));
          ctx.lineTo(px(mundo.xmax), py(y));
          ctx.stroke();
        }
        // El 0 de la esquina ya lo pone el eje x
        if (Math.abs(y - mundo.ymin) < 1e-9 && Math.abs(mundo.xmin) < 1e-9) continue;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(String(Math.round(y * 1000) / 1000), px(mundo.xmin) - 6, py(y));
      }
      ctx.strokeStyle = COLORES.tinta;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px(mundo.xmin), py(mundo.ymax));
      ctx.lineTo(px(mundo.xmin), py(mundo.ymin));
      ctx.lineTo(px(mundo.xmax), py(mundo.ymin));
      ctx.stroke();
      ctx.fillStyle = COLORES.tinta;
      ctx.font = "600 12px system-ui, sans-serif";
      if (op.x) {
        ctx.textAlign = "right";
        ctx.textBaseline = "top";
        ctx.fillText(String(op.x), px(mundo.xmax), py(mundo.ymin) + 22);
      }
      if (op.y) {
        ctx.save();
        ctx.translate(14, py(mundo.ymax));
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(String(op.y), 0, 0);
        ctx.restore();
      }
      ctx.restore();
    },
  };

  // Ciclo
  function definiciones() {
    return {
      parametros: ordenParametros.map(function (id) {
        var p = parametros[id];
        return { id: p.id, nombre: p.nombre, unidad: p.unidad, min: p.min, max: p.max, paso: p.paso, valor: p.valor, opciones: p.opciones, interruptor: p.interruptor, descripcion: p.descripcion, tope: p.tope, ideal: p.ideal, real: p.real };
      }),
      medidores: ordenMedidores.map(function (id) {
        var m = medidores[id];
        return { id: m.id, nombre: m.nombre, unidad: m.unidad, decimales: m.decimales };
      }),
      graficas: ordenGraficas.map(function (id) {
        var g = graficas[id];
        return { id: g.id, titulo: g.titulo, x: g.x, y: g.y };
      }),
      botones: ordenBotones.map(function (id) {
        return { id: id, nombre: botones[id].nombre };
      }),
      inicio: { esperar: !!(sim && sim.esperarInicio), texto: sim && sim.textoInicio ? String(sim.textoInicio) : "" },
      tocar: !!(sim && sim.tocar),
    };
  }

  function reiniciar() {
    t = 0;
    acumulado = 0;
    terminado = false;
    for (var i = 0; i < ordenGraficas.length; i++) lab.limpiar(ordenGraficas[i]);
    for (var j = 0; j < ordenMedidores.length; j++) medidores[ordenMedidores[j]].valor = null;
    try {
      if (sim && typeof sim.preparar === "function") sim.preparar();
    } catch (e) {
      reportar("preparar", e);
    }
    enviarEstado(true);
  }

  // Vuelve al inicio
  function volverAPreparar() {
    reiniciar();
    if (sim && sim.esperarInicio) {
      esperando = true;
      corriendo = false;
    } else {
      esperando = false;
      corriendo = true;
      corrida++;
    }
  }

  function lanzar() {
    if (terminado || (!esperando && sim && sim.esperarInicio && t > 0)) reiniciar();
    esperando = false;
    terminado = false;
    corriendo = true;
    corrida++;
  }

  function enviarEstado(forzar) {
    if (probando) return;
    var ahora = performance.now();
    if (!forzar && ahora - ultimoEstado < 150) return;
    ultimoEstado = ahora;
    var valores = {};
    for (var i = 0; i < ordenParametros.length; i++) valores[ordenParametros[i]] = parametros[ordenParametros[i]].valor;
    var medidas = {};
    for (var j = 0; j < ordenMedidores.length; j++) medidas[ordenMedidores[j]] = medidores[ordenMedidores[j]].valor;
    var nuevos = {};
    for (var k = 0; k < ordenGraficas.length; k++) {
      var g = graficas[ordenGraficas[k]];
      nuevos[g.id] = { limpia: g.limpia, puntos: g.nuevos };
      g.nuevos = [];
      g.limpia = false;
    }
    enviar({ tipo: "estado", t: t, corriendo: corriendo, esperando: esperando, terminado: terminado, corrida: corrida, parametros: valores, medidas: medidas, graficas: nuevos });
  }

  function ajustarTamano() {
    var w = Math.max(50, window.innerWidth);
    var h = Math.max(50, window.innerHeight);
    if (lienzo.width !== Math.round(w * dpr) || lienzo.height !== Math.round(h * dpr)) {
      lienzo.width = Math.round(w * dpr);
      lienzo.height = Math.round(h * dpr);
      lienzo.style.width = w + "px";
      lienzo.style.height = h + "px";
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function cuadro(ahora) {
    requestAnimationFrame(cuadro);
    var dtReal = ultimoCuadro ? Math.min(0.1, (ahora - ultimoCuadro) / 1000) : 0;
    ultimoCuadro = ahora;
    ajustarTamano();
    if (probando) return;
    if (corriendo && sim && typeof sim.paso === "function") {
      acumulado += dtReal * velocidad;
      var pasos = 0;
      while (acumulado >= DT && pasos < 2000) {
        try {
          var r = sim.paso(DT, t);
          if (r === false) {
            // la simulación avisa que terminó
            corriendo = false;
            terminado = true;
            enviarEstado(true);
          }
        } catch (e) {
          reportar("paso", e);
          corriendo = false;
          break;
        }
        t += DT;
        acumulado -= DT;
        pasos++;
        if (!corriendo) break;
      }
    }
    pintar();
    enviarEstado(false);
  }

  // Un cuadro del dibujo; también se llama al capturar, por si la pestaña está oculta y no hay cuadros
  function pintar() {
    try {
      d.limpiar();
      if (sim && typeof sim.dibujar === "function") sim.dibujar(d, t);
      dibujoFallo = false;
    } catch (e) {
      if (!dibujoFallo) reportar("dibujar", e);
      dibujoFallo = true;
    }
  }

  // Pruebas: corre sin dibujar, en tramos cortos

  var canal = new MessageChannel();
  var pendiente = null;
  canal.port1.onmessage = function () {
    var f = pendiente;
    pendiente = null;
    if (f) f();
  };
  function despues(f) {
    pendiente = f;
    canal.port2.postMessage(0);
  }

  function fijarValor(p, v) {
    if (p.opciones) {
      v = String(v);
      if (p.opciones.indexOf(v) < 0) throw new Error('El control "' + p.id + '" no tiene la opción "' + v + '" (tiene: ' + p.opciones.join(", ") + ")");
      p.valor = v;
    } else if (p.interruptor) p.valor = v === true || v === "true";
    else p.valor = limitar(num(Number(v), p.valor), p.tope[0], p.tope[1]);
  }

  function correrPruebas(id, pruebas) {
    probando = true;
    var originales = {};
    for (var i = 0; i < ordenParametros.length; i++) originales[ordenParametros[i]] = parametros[ordenParametros[i]].valor;
    var resultados = [];
    var indice = 0;

    function terminar() {
      for (var k in originales) parametros[k].valor = originales[k];
      probando = false;
      volverAPreparar();
      enviar({ tipo: "pruebas", id: id, resultados: resultados });
    }

    function siguiente() {
      if (indice >= pruebas.length) return terminar();
      var pr = pruebas[indice++] || {};
      var res = { obtenido: null, error: null, termino: false, segundos: 0 };
      resultados.push(res);
      try {
        if (!sim || typeof sim.paso !== "function") throw new Error("No hay simulación que probar");
        if (!medidores[pr.medidor]) throw new Error('No existe el medidor "' + pr.medidor + '"');
        for (var k in originales) parametros[k].valor = originales[k];
        var cambios = Array.isArray(pr.cambios) ? pr.cambios : [];
        for (var c = 0; c < cambios.length; c++) {
          var p = parametros[cambios[c].id];
          if (!p) throw new Error('No existe el control "' + cambios[c].id + '"');
          fijarValor(p, cambios[c].valor);
        }
        for (var c2 = 0; c2 < cambios.length; c2++) {
          if (typeof sim.alCambiar === "function") sim.alCambiar(cambios[c2].id, parametros[cambios[c2].id].valor);
        }
        reiniciar();
      } catch (e) {
        res.error = String((e && e.message) || e);
        res.linea = lineaDelError(e);
        return despues(siguiente);
      }
      var limite = limitar(num(Number(pr.segundos), 5), DT, 600);
      var modo = pr.modo || "final";
      var suma = 0;
      var cuenta = 0;
      var maximo = -Infinity;
      var minimo = Infinity;
      var inicio = performance.now();

      function tramo() {
        var tope = performance.now() + 20;
        var fin = false;
        try {
          while (!fin) {
            for (var n = 0; n < 40; n++) {
              var r = sim.paso(DT, t);
              t += DT;
              var v = medidores[pr.medidor].valor;
              if (v !== null) {
                suma += v;
                cuenta++;
                if (v > maximo) maximo = v;
                if (v < minimo) minimo = v;
              }
              if (r === false) {
                res.termino = true;
                fin = true;
                break;
              }
              if (t >= limite) {
                fin = true;
                break;
              }
            }
            if (performance.now() > tope) break;
          }
        } catch (e) {
          res.error = "Error en paso: " + String((e && e.message) || e);
          res.linea = lineaDelError(e);
          fin = true;
        }
        res.segundos = t;
        if (!fin && performance.now() - inicio > 4000) {
          res.error = "La prueba tardó demasiado: en 4 s de reloj solo simuló " + t.toFixed(2) + " de " + limite + " s";
          fin = true;
        }
        if (!fin) return despues(tramo);
        if (!res.error) {
          var final = medidores[pr.medidor].valor;
          res.obtenido =
            modo === "maximo" ? (cuenta ? maximo : null) : modo === "minimo" ? (cuenta ? minimo : null) : modo === "promedio" ? (cuenta ? suma / cuenta : null) : final;
          if (res.obtenido === null) res.error = 'El medidor "' + pr.medidor + '" no marcó nada';
        }
        despues(siguiente);
      }
      despues(tramo);
    }
    despues(siguiente);
  }

  window.addEventListener("message", function (e) {
    var m = e.data;
    if (!m || m.destino !== "probeta-sim") return;
    if (probando && m.tipo !== "captura") return;
    switch (m.tipo) {
      case "parametro": {
        var p = parametros[m.id];
        if (!p) return;
        // Una opción que no existe se ignora
        if (p.opciones) {
          if (p.opciones.indexOf(String(m.valor)) < 0) return;
          p.valor = String(m.valor);
        } else if (p.interruptor) p.valor = m.valor === true || m.valor === "true";
        else p.valor = limitar(num(Number(m.valor), p.valor), p.tope[0], p.tope[1]);
        try {
          if (sim && typeof sim.alCambiar === "function") sim.alCambiar(p.id, p.valor);
        } catch (err) {
          reportar("alCambiar", err);
        }
        if (!sim || sim.reiniciarAlCambiar !== false) volverAPreparar();
        enviarEstado(true);
        break;
      }
      case "reproducir":
        if (esperando || terminado) lanzar();
        else corriendo = true;
        enviarEstado(true);
        break;
      case "pausar":
        corriendo = false;
        enviarEstado(true);
        break;
      case "reiniciar":
        volverAPreparar();
        enviarEstado(true);
        break;
      case "velocidad":
        velocidad = limitar(num(Number(m.valor), 1), 0.1, 5);
        break;
      case "boton":
        try {
          if (botones[m.id]) botones[m.id].accion();
        } catch (err) {
          reportar("boton", err);
        }
        enviarEstado(true);
        break;
      case "pruebas":
        correrPruebas(m.id, Array.isArray(m.pruebas) ? m.pruebas : []);
        break;
      case "captura":
        try {
          ajustarTamano();
          if (!probando) pintar();
          enviar({ tipo: "captura", id: m.id, imagen: lienzo.toDataURL("image/jpeg", 0.75) });
        } catch (err) {
          enviar({ tipo: "captura", id: m.id, imagen: null });
        }
        break;
    }
  });

  // Arranque
  ajustarTamano();
  try {
    new Function("lab", "d", window.__CODIGO__ || "")(lab, d);
  } catch (e) {
    reportar("codigo", e);
  }
  if (!sim) {
    enviar({ tipo: "error", donde: "codigo", mensaje: "El código no llamó a lab.simulacion({ ... })", linea: null, pila: "" });
  }
  listo = true;
  enviar({ tipo: "listo", definiciones: definiciones() });
  volverAPreparar();
  enviarEstado(true);

  // Toques en el lienzo, en coordenadas del mundo
  lienzo.style.touchAction = "none";
  function puntero(nombre, e) {
    if (!sim || !sim.tocar || typeof sim.tocar[nombre] !== "function" || probando) return undefined;
    var caja = lienzo.getBoundingClientRect();
    try {
      return sim.tocar[nombre](mundoX(e.clientX - caja.left), mundoY(e.clientY - caja.top));
    } catch (err) {
      reportar("tocar", err);
    }
  }
  lienzo.addEventListener("pointerdown", function (e) {
    if (puntero("inicio", e) === false) return;
    if (sim && sim.tocar) {
      arrastrando = true;
      lienzo.setPointerCapture(e.pointerId);
      lienzo.style.cursor = "grabbing";
    }
  });
  lienzo.addEventListener("pointermove", function (e) {
    if (arrastrando) puntero("mover", e);
    else puntero("sobre", e); // hover
  });
  lienzo.addEventListener("pointerleave", function () {
    if (!arrastrando && sim && sim.tocar && typeof sim.tocar.sobre === "function") {
      try {
        sim.tocar.sobre(null, null);
      } catch (err) {
        reportar("tocar", err);
      }
    }
  });
  function soltar(e) {
    if (!arrastrando) return;
    arrastrando = false;
    lienzo.style.cursor = sim && sim.tocar ? "grab" : "";
    puntero("fin", e);
    enviarEstado(true);
  }
  lienzo.addEventListener("pointerup", soltar);
  lienzo.addEventListener("pointercancel", soltar);
  if (sim && sim.tocar) lienzo.style.cursor = "grab";

  requestAnimationFrame(cuadro);
})();
