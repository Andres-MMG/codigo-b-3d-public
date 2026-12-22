# Juego de la vida de hoja

La acción **Juego de la vida** aparece únicamente después de encontrar una simetría local y usa las celdas de ese espejo ganador como semilla. Se ejecuta localmente en el navegador; no envía ni guarda datos.

La evolución aplica Conway B3/S23 a las coordenadas `fila:columna` originales. La cuadrícula es finita: los bordes no se conectan entre sí. La vista diferencia la semilla rosa, el estado derivado verde y las celdas que coinciden en violeta.

Los controles permiten ejecutar, pausar, avanzar una generación y reiniciar. La ejecución se detiene al quedar vacía, repetir una configuración anterior o alcanzar 80 generaciones. Cambiar el patrón ganador cancela el temporizador y reinicia la simulación con la nueva semilla.
