// Péndulo simple, con fricción opcional
var largo = lab.parametro("largo", { nombre: "Largo de la cuerda", min: 0.2, max: 3, paso: 0.1, valor: 1.5, unidad: "m", limites: [0.05, 20] });
var inicial = lab.parametro("angulo", { nombre: "Ángulo inicial", min: 5, max: 80, paso: 1, valor: 30, unidad: "°", limites: [1, 175] });
var friccion = lab.parametro("friccion", { nombre: "Fricción", min: 0, max: 0.6, paso: 0.05, valor: 0, unidad: "1/s", limites: [0, 5], ideal: 0, real: 0.15 });
var planeta = lab.parametro("planeta", { nombre: "Gravedad de", opciones: ["Tierra", "Luna", "Marte"], valor: "Tierra" });

lab.medidor("periodo", { nombre: "Periodo medido", unidad: "s", decimales: 3 });
lab.medidor("teorico", { nombre: "Periodo 2π√(L/g)", unidad: "s", decimales: 3 });
lab.medidor("angulo", { nombre: "Ángulo actual", unidad: "°", decimales: 1 });
lab.grafica("angulo_t", { titulo: "Ángulo contra tiempo", x: "t (s)", y: "θ (°)" });

var GRAVEDAD = { Tierra: 9.81, Luna: 1.62, Marte: 3.71 };
var theta, omega, cruces, ultimoPunto, estela;
var lado = 1; // de qué lado se soltó

lab.simulacion({
  esperarInicio: true,
  textoInicio: "Soltar",
  preparar: function () {
    theta = (lado * inicial.valor * Math.PI) / 180;
    omega = 0;
    cruces = [];
    ultimoPunto = -1;
    estela = [];
    lab.medir("teorico", 2 * Math.PI * Math.sqrt(largo.valor / GRAVEDAD[planeta.valor]));
  },
  paso: function (dt, t) {
    var g = GRAVEDAD[planeta.valor];
    var antes = theta;
    // Runge-Kutta 4
    var f = function (th, om) {
      return [om, -(g / largo.valor) * Math.sin(th) - friccion.valor * om];
    };
    var k1 = f(theta, omega);
    var k2 = f(theta + (k1[0] * dt) / 2, omega + (k1[1] * dt) / 2);
    var k3 = f(theta + (k2[0] * dt) / 2, omega + (k2[1] * dt) / 2);
    var k4 = f(theta + k3[0] * dt, omega + k3[1] * dt);
    theta += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    omega += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    // Periodo: dos veces el tiempo entre cruces
    if ((antes < 0 && theta >= 0) || (antes > 0 && theta <= 0)) {
      cruces.push(t + (dt * antes) / (antes - theta)); // cruce interpolado
      if (cruces.length >= 2) lab.medir("periodo", 2 * (cruces[cruces.length - 1] - cruces[cruces.length - 2]));
    }
    lab.medir("angulo", (theta * 180) / Math.PI);
    if (t - ultimoPunto >= 0.03) {
      ultimoPunto = t;
      lab.punto("angulo_t", t, (theta * 180) / Math.PI);
    }
  },
  dibujar: function (d) {
    var L = largo.valor;
    d.mundo(-3.4, 3.4, -3.4, 0.4, { ejes: false });
    d.limpiar();
    var bx = L * Math.sin(theta);
    var by = -L * Math.cos(theta);
    estela.push([bx, by]);
    if (estela.length > 90) estela.shift();
    if (lab.esperando) {
      // Arco del recorrido
      var arco = [];
      var t0 = (inicial.valor * Math.PI) / 180;
      for (var k = 0; k <= 40; k++) {
        var th = lado * (t0 - (2 * t0 * k) / 40);
        arco.push([L * Math.sin(th), -L * Math.cos(th)]);
      }
      d.puntitos(arco, { color: "azul", separacion: 13, radio: 3, iguales: true, opacidad: 0.55 });
      d.texto(0, 0.25, "Jala la bola para cambiar el ángulo y el largo", { color: "suave", tamano: 13, alinear: "centro" });
      estela.length = 0;
    }
    d.linea(-0.6, 0, 0.6, 0, { color: "tinta", grosor: 5 });
    d.linea(0, 0, 0, -L - 0.2, { color: "suave", grosor: 1, guion: true });
    d.trazo(estela, { color: "#bcd3f7", grosor: 3 });
    d.linea(0, 0, bx, by, { color: "tinta", grosor: 2 });
    d.circulo(0, 0, 4, { pixeles: true, relleno: "tinta" });
    d.circulo(bx, by, 0.09 + L * 0.03, { relleno: "naranja", color: "tinta" });
    var thetaGrados = Math.round((theta * 180) / Math.PI);
    d.texto(0.12, -0.35, "θ = " + thetaGrados + "°", { color: "azul", tamano: 14, negritas: true });
  },
  // Arrastrar la bola cambia ángulo y largo
  tocar: {
    inicio: function (px, py) {
      var bx = largo.valor * Math.sin(theta);
      var by = -largo.valor * Math.cos(theta);
      if (Math.hypot(px - bx, py - by) > 0.6) return false;
    },
    mover: function (px, py) {
      var ang = (Math.atan2(px, -py) * 180) / Math.PI;
      var signo = ang < 0 ? -1 : 1;
      lab.fijar("angulo", Math.round(Math.min(80, Math.max(5, Math.abs(ang)))));
      lab.fijar("largo", Math.round(Math.min(3, Math.max(0.2, Math.hypot(px, py))) * 10) / 10);
      lado = signo;
    },
  },
});
