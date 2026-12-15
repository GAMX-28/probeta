# Arma public/demos/*.json desde los .js de esta carpeta
import json, os
aqui = os.path.dirname(os.path.abspath(__file__))
salida = os.path.join(aqui, "..", "public", "demos")
os.makedirs(salida, exist_ok=True)

DEMOS = {
  "tiro": {
    "es": {"titulo": "Tiro parabólico", "tema": "Tiro parabólico",
      "resumen": "Un proyectil sale con cierta velocidad y ángulo. Se ve su trayectoria, sus componentes de velocidad y cuánto llega lejos, en la Tierra, la Luna o Marte, con o sin aire.",
      "conceptos": ["Movimiento en dos dimensiones", "Componentes de la velocidad", "Alcance = v² sen(2θ) / g", "Resistencia del aire"],
      "experimentos": [
        {"titulo": "Ángulos complementarios", "pregunta": "Con la misma velocidad, ¿qué llega más lejos: 30° o 60°?", "opciones": ["30°", "60°", "Llegan igual"], "cambios": [{"id": "angulo", "valor": 30}], "observar": "Sin aire, 30° y 60° llegan igual de lejos porque sen(2·30°) = sen(2·60°)."},
        {"titulo": "En la Luna", "pregunta": "Si disparamos igual pero en la Luna, ¿qué pasa con el alcance?", "opciones": ["Queda igual", "Unas 6 veces más", "El doble"], "cambios": [{"id": "planeta", "valor": "Luna"}], "observar": "La gravedad de la Luna es unas 6 veces menor, y el alcance es inversamente proporcional a g."},
        {"titulo": "Con aire", "pregunta": "Con resistencia del aire, ¿el mejor ángulo sigue siendo 45°?", "opciones": ["Sí", "Es menor que 45°", "Es mayor que 45°"], "cambios": [{"id": "aire", "valor": True}, {"id": "v0", "valor": 40}], "observar": "Con aire el alcance baja y el ángulo óptimo queda por debajo de 45°."}
      ]},
    "en": {"titulo": "Projectile motion", "tema": "Projectile motion",
      "resumen": "A projectile is launched with a given speed and angle. You see its path, its velocity components and how far it goes, on Earth, the Moon or Mars, with or without air.",
      "conceptos": ["Motion in two dimensions", "Velocity components", "Range = v² sin(2θ) / g", "Air resistance"],
      "experimentos": [
        {"titulo": "Complementary angles", "pregunta": "At the same speed, which goes farther: 30° or 60°?", "opciones": ["30°", "60°", "Same distance"], "cambios": [{"id": "angulo", "valor": 30}], "observar": "Without air, 30° and 60° go the same distance because sin(2·30°) = sin(2·60°)."},
        {"titulo": "On the Moon", "pregunta": "Same launch on the Moon: what happens to the range?", "opciones": ["Stays the same", "About 6 times more", "Twice as much"], "cambios": [{"id": "planeta", "valor": "Moon"}], "observar": "Moon gravity is about 6 times smaller, and range is inversely proportional to g."},
        {"titulo": "With air", "pregunta": "With air resistance, is 45° still the best angle?", "opciones": ["Yes", "It's lower than 45°", "It's higher than 45°"], "cambios": [{"id": "aire", "valor": True}, {"id": "v0", "valor": 40}], "observar": "With air the range drops and the best angle is below 45°."}
      ]},
    "traducir": {"Velocidad inicial": "Initial speed", "\"Ángulo\"": "\"Angle\"", "Gravedad de": "Gravity on", "\"Tierra\"": "\"Earth\"", "\"Luna\"": "\"Moon\"", "\"Marte\"": "\"Mars\"", "Tierra:": "Earth:", "Luna:": "Moon:", "Marte:": "Mars:", "Resistencia del aire": "Air resistance", "\"Alcance\"": "\"Range\"", "Altura máxima": "Max height", "Tiempo de vuelo": "Flight time", "Altura contra tiempo": "Height vs time", "\"Lanzar\"": "\"Launch\"", "Arrastra para apuntar. Mueve la bandera a donde crees que cae.": "Drag to aim. Move the flag to where you think it lands.", "Tu predicción del alcance": "Your range prediction", "\"Tu predicción\"": "\"Your prediction\"", "Ver toda la trayectoria antes de lanzar": "Show the whole path before launching", "Diferencia con tu predicción": "Difference from your prediction", "Borrar trayectorias": "Erase paths"},
  },
  "gas": {
    "es": {"titulo": "Gas ideal", "tema": "Gas ideal",
      "resumen": "Partículas que rebotan en una caja con pistón. La presión sale de los choques contra las paredes, y se ve cómo cambia con la temperatura, el volumen y la cantidad de partículas.",
      "conceptos": ["Teoría cinética", "PV = NkT", "Ley de Boyle", "Ley de Gay-Lussac"],
      "experimentos": [
        {"titulo": "Calentar el gas", "pregunta": "Si duplicamos la temperatura (300 K a 600 K), ¿qué le pasa a la presión?", "opciones": ["Se queda igual", "Se duplica", "Se cuadruplica"], "cambios": [{"id": "temperatura", "valor": 600}], "observar": "A volumen constante la presión es proporcional a la temperatura: se duplica."},
        {"titulo": "Apretar la caja", "pregunta": "Si hacemos la caja de la mitad de ancho, ¿qué pasa con la presión?", "opciones": ["Baja a la mitad", "Se duplica", "No cambia"], "cambios": [{"id": "volumen", "valor": 3}], "observar": "A temperatura constante, P·V se mantiene: con la mitad de volumen, el doble de presión."},
        {"titulo": "Más partículas", "pregunta": "Si duplicamos las partículas, ¿qué pasa con la presión?", "opciones": ["Sube", "Baja", "Igual"], "cambios": [{"id": "particulas", "valor": 160}], "observar": "Más partículas, más choques por segundo: la presión sube en proporción."}
      ]},
    "en": {"titulo": "Ideal gas", "tema": "Ideal gas",
      "resumen": "Particles bouncing in a box with a piston. Pressure comes from collisions with the walls, and you can see how it changes with temperature, volume and number of particles.",
      "conceptos": ["Kinetic theory", "PV = NkT", "Boyle's law", "Gay-Lussac's law"],
      "experimentos": [
        {"titulo": "Heat the gas", "pregunta": "If we double the temperature (300 K to 600 K), what happens to the pressure?", "opciones": ["Stays the same", "Doubles", "Quadruples"], "cambios": [{"id": "temperatura", "valor": 600}], "observar": "At constant volume, pressure is proportional to temperature: it doubles."},
        {"titulo": "Squeeze the box", "pregunta": "If the box is half as wide, what happens to the pressure?", "opciones": ["Halves", "Doubles", "No change"], "cambios": [{"id": "volumen", "valor": 3}], "observar": "At constant temperature, P·V stays the same: half the volume, twice the pressure."},
        {"titulo": "More particles", "pregunta": "If we double the particles, what happens to the pressure?", "opciones": ["Goes up", "Goes down", "Same"], "cambios": [{"id": "particulas", "valor": 160}], "observar": "More particles, more collisions per second: pressure goes up in proportion."}
      ]},
    "traducir": {"\"Temperatura\"": "\"Temperature\"", "\"Partículas\"": "\"Particles\"", "Ancho de la caja": "Box width", "\"Presión\"": "\"Pressure\"", "Rapidez promedio": "Average speed", "Presión contra tiempo": "Pressure vs time", "Azul: lentas, rojo: rápidas. Arrastra el pistón": "Blue: slow, red: fast. Drag the piston"},
  },
  "pendulo": {
    "es": {"titulo": "Péndulo simple", "tema": "Péndulo",
      "resumen": "Un péndulo que se suelta desde un ángulo. Se mide su periodo y se compara con la fórmula 2π√(L/g), con fricción y en otros planetas.",
      "conceptos": ["Movimiento oscilatorio", "Periodo T = 2π√(L/g)", "Aproximación de ángulos pequeños", "Amortiguamiento"],
      "experimentos": [
        {"titulo": "Cuerda más larga", "pregunta": "Si duplicamos el largo de la cuerda, ¿qué le pasa al periodo?", "opciones": ["Se duplica", "Aumenta unas 1.4 veces", "No cambia"], "cambios": [{"id": "largo", "valor": 3}], "observar": "El periodo va con la raíz del largo: √2 ≈ 1.41 veces más."},
        {"titulo": "Ángulo inicial", "pregunta": "¿El periodo depende del ángulo desde el que lo sueltas?", "opciones": ["Sí, mucho", "Casi no, en ángulos chicos", "Se duplica"], "cambios": [{"id": "angulo", "valor": 10}], "observar": "En ángulos chicos el periodo casi no cambia; en ángulos grandes crece un poco."},
        {"titulo": "En la Luna", "pregunta": "Si lo llevamos a la Luna, ¿cómo oscila?", "opciones": ["Más rápido", "Más lento", "Igual"], "cambios": [{"id": "planeta", "valor": "Luna"}], "observar": "Con menos gravedad el periodo crece: unas 2.5 veces más lento."}
      ]},
    "en": {"titulo": "Simple pendulum", "tema": "Pendulum",
      "resumen": "A pendulum released from an angle. Its period is measured and compared with 2π√(L/g), with friction and on other planets.",
      "conceptos": ["Oscillatory motion", "Period T = 2π√(L/g)", "Small angle approximation", "Damping"],
      "experimentos": [
        {"titulo": "Longer string", "pregunta": "If we double the string length, what happens to the period?", "opciones": ["Doubles", "Grows about 1.4 times", "No change"], "cambios": [{"id": "largo", "valor": 3}], "observar": "The period goes with the square root of the length: √2 ≈ 1.41 times longer."},
        {"titulo": "Starting angle", "pregunta": "Does the period depend on the starting angle?", "opciones": ["Yes, a lot", "Barely, at small angles", "It doubles"], "cambios": [{"id": "angulo", "valor": 10}], "observar": "At small angles the period barely changes; at large angles it grows a bit."},
        {"titulo": "On the Moon", "pregunta": "If we take it to the Moon, how does it swing?", "opciones": ["Faster", "Slower", "Same"], "cambios": [{"id": "planeta", "valor": "Moon"}], "observar": "With less gravity the period grows: about 2.5 times slower."}
      ]},
    "traducir": {"Largo de la cuerda": "String length", "Ángulo inicial": "Starting angle", "\"Fricción\"": "\"Friction\"", "Gravedad de": "Gravity on", "\"Tierra\"": "\"Earth\"", "\"Luna\"": "\"Moon\"", "\"Marte\"": "\"Mars\"", "Tierra:": "Earth:", "Luna:": "Moon:", "Marte:": "Mars:", "Periodo medido": "Measured period", "Periodo 2π√(L/g)": "Period 2π√(L/g)", "Ángulo actual": "Current angle", "Ángulo contra tiempo": "Angle vs time", "\"Soltar\"": "\"Release\"", "Jala la bola para cambiar el ángulo y el largo": "Pull the bob to change the angle and the length"},
  },
}


def prueba(descripcion, cambios, segundos, medidor, modo, calculo, esperado, margen):
    return {"descripcion": descripcion, "cambios": [{"id": a, "valor": b} for a, b in cambios], "segundos": segundos,
            "medidor": medidor, "modo": modo, "calculo": calculo, "esperado": esperado, "margen": margen}

PRUEBAS = {
  "tiro": {
    "es": [
      prueba("Alcance sin aire a 45°", [("v0", 20), ("angulo", 45), ("planeta", "Tierra"), ("aire", False)], 5, "alcance", "final", "R = v0² sen(2θ) / g = 20² · sen 90° / 9.81 = 40.77 m", 40.77, 0.05),
      prueba("Altura máxima a 60°", [("v0", 20), ("angulo", 60), ("planeta", "Tierra"), ("aire", False)], 5, "altura", "final", "H = (v0 sen θ)² / 2g = (20 · sen 60°)² / 19.62 = 15.29 m", 15.29, 0.02),
      prueba("Tiempo de vuelo en la Luna", [("v0", 10), ("angulo", 30), ("planeta", "Luna"), ("aire", False)], 10, "vuelo", "final", "T = 2 v0 sen θ / g = 2 · 10 · 0.5 / 1.62 = 6.173 s", 6.173, 0.01),
    ],
    "en": [
      prueba("Range without air at 45°", [("v0", 20), ("angulo", 45), ("planeta", "Earth"), ("aire", False)], 5, "alcance", "final", "R = v0² sin(2θ) / g = 20² · sin 90° / 9.81 = 40.77 m", 40.77, 0.05),
      prueba("Max height at 60°", [("v0", 20), ("angulo", 60), ("planeta", "Earth"), ("aire", False)], 5, "altura", "final", "H = (v0 sin θ)² / 2g = (20 · sin 60°)² / 19.62 = 15.29 m", 15.29, 0.02),
      prueba("Flight time on the Moon", [("v0", 10), ("angulo", 30), ("planeta", "Moon"), ("aire", False)], 10, "vuelo", "final", "T = 2 v0 sin θ / g = 2 · 10 · 0.5 / 1.62 = 6.173 s", 6.173, 0.01),
    ],
  },
  "gas": {
    "es": [
      prueba("PV / NT a 300 K", [("temperatura", 300), ("particulas", 250), ("volumen", 6)], 12, "pv_nt", "promedio", "En 2D, P·A = N⟨v²⟩/2 y aquí ⟨v²⟩ = 0.0156·T, con la presión mostrada ×10: PV/NT = 0.078", 0.078, 0.008),
      prueba("PV / NT a 900 K con la mitad de caja", [("temperatura", 900), ("particulas", 200), ("volumen", 3)], 12, "pv_nt", "promedio", "La misma constante aunque cambien T, V y N: PV/NT = 0.078", 0.078, 0.008),
      prueba("Rapidez promedio a 400 K", [("temperatura", 400), ("particulas", 250), ("volumen", 6)], 2, "rapidez", "promedio", "⟨|v|⟩ = 0.12 √T = 0.12 · 20 = 2.4 m/s", 2.4, 0.15),
    ],
    "en": [
      prueba("PV / NT at 300 K", [("temperatura", 300), ("particulas", 250), ("volumen", 6)], 12, "pv_nt", "promedio", "In 2D, P·A = N⟨v²⟩/2 and here ⟨v²⟩ = 0.0156·T, with pressure shown ×10: PV/NT = 0.078", 0.078, 0.008),
      prueba("PV / NT at 900 K in half the box", [("temperatura", 900), ("particulas", 200), ("volumen", 3)], 12, "pv_nt", "promedio", "Same constant even when T, V and N change: PV/NT = 0.078", 0.078, 0.008),
      prueba("Average speed at 400 K", [("temperatura", 400), ("particulas", 250), ("volumen", 6)], 2, "rapidez", "promedio", "⟨|v|⟩ = 0.12 √T = 0.12 · 20 = 2.4 m/s", 2.4, 0.15),
    ],
  },
  "pendulo": {
    "es": [
      prueba("Periodo en ángulo chico", [("largo", 1.5), ("angulo", 5), ("friccion", 0), ("planeta", "Tierra")], 8, "periodo", "final", "T = 4√(L/g) · K(sen 2.5°) = 2.458 s, casi igual a 2π√(L/g)", 2.458, 0.005),
      prueba("Periodo soltándolo desde 80°", [("largo", 1), ("angulo", 80), ("friccion", 0), ("planeta", "Tierra")], 8, "periodo", "final", "T = 4√(L/g) · K(sen 40°) = 2.282 s, un 14% más que 2π√(L/g)", 2.282, 0.005),
      prueba("Periodo en la Luna", [("largo", 1), ("angulo", 10), ("friccion", 0), ("planeta", "Luna")], 15, "periodo", "final", "T = 4√(L/g) · K(sen 5°) = 4.946 s", 4.946, 0.01),
    ],
    "en": [
      prueba("Period at a small angle", [("largo", 1.5), ("angulo", 5), ("friccion", 0), ("planeta", "Earth")], 8, "periodo", "final", "T = 4√(L/g) · K(sin 2.5°) = 2.458 s, almost 2π√(L/g)", 2.458, 0.005),
      prueba("Period released from 80°", [("largo", 1), ("angulo", 80), ("friccion", 0), ("planeta", "Earth")], 8, "periodo", "final", "T = 4√(L/g) · K(sin 40°) = 2.282 s, 14% more than 2π√(L/g)", 2.282, 0.005),
      prueba("Period on the Moon", [("largo", 1), ("angulo", 10), ("friccion", 0), ("planeta", "Moon")], 15, "periodo", "final", "T = 4√(L/g) · K(sin 5°) = 4.946 s", 4.946, 0.01),
    ],
  },
}

indice = {"es": [], "en": []}
for id_, d in DEMOS.items():
    codigo = open(os.path.join(aqui, id_ + ".js"), encoding="utf-8").read()
    for idioma in ("es", "en"):
        c = codigo
        if idioma == "en":
            for a, b in d["traducir"].items():
                assert a in c, (id_, a)
                c = c.replace(a, b)
        sim = dict(d[idioma]); sim["codigo"] = c; sim["pruebas"] = PRUEBAS[id_][idioma]; sim["idioma"] = idioma
        json.dump(sim, open(os.path.join(salida, f"{id_}.{idioma}.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        indice[idioma].append({"id": id_, "titulo": sim["titulo"], "resumen": sim["resumen"]})
json.dump(indice, open(os.path.join(salida, "indice.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("listo", [f for f in os.listdir(salida)])

# Ejemplo para el prompt
ejemplo = open(os.path.join(aqui, "tiro.js"), encoding="utf-8").read()
open(os.path.join(aqui, "..", "lib", "ejemploSim.ts"), "w", encoding="utf-8").write(
    "// Generado por simulaciones/armar.py\nexport const EJEMPLO_SIM = " + json.dumps(ejemplo, ensure_ascii=False) + ";\n")
