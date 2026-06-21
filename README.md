# Boulder Planner 🧗

Planificador de beta de boulder: sacás una foto a un bloque, la ponés en escala,
y manejás un avatar tipo *Cairn* moviendo extremidad por extremidad sobre las
presas. La app calcula el centro de masa y un score de equilibrio en tiempo real,
y reproduce la secuencia completa de tomas como un replay.

## Cómo se usa

1. **📷 Subir foto** del boulder (sidebar izquierda).
2. **📏 Escala**: elegí la herramienta y marcá dos puntos de distancia conocida
   (p. ej. la altura de un crashpad), después ingresá los metros. Esto da la
   escala real para dimensionar el avatar.
3. **⭕ Holds**: marcá las presas con clic. Elegí el tipo en la sidebar.
4. **🧍 Posar**: arrastrá manos y pies a las presas. Al soltar sobre una presa la
   extremidad queda fijada y el resto del cuerpo se relaja con física (gravedad +
   restricciones). El marcador amarillo/rojo es el centro de masa; la línea cian
   es la base de apoyo.
5. **📸 Capturar toma** guarda la pose como un paso de la beta.
6. **▶️ Replay** interpola entre tomas para ver la secuencia.

Todo se guarda automáticamente en el navegador (IndexedDB). Podés exportar/importar
el proyecto como JSON.

## Stack

- **Vite + React + TypeScript** — UI.
- **Three.js** (`OrthographicCamera`) — render 2D, preparado para 3D.
- **Solver Verlet/PBD propio** (`src/physics/`) — ragdoll híbrido controlable.
- **Zustand** + **IndexedDB** (`idb`) — estado y persistencia.

## Desarrollo

```bash
npm install
npm run dev      # servidor de desarrollo
npm test         # tests (Vitest)
npm run build    # build de producción + typecheck
npm run preview  # previsualizar el build
```

## Deploy a GitHub Pages

El workflow `.github/workflows/deploy.yml` compila y publica en cada push a `main`.

1. Creá un repo en GitHub llamado **`boulder-planner`** (el `base` en
   `vite.config.ts` asume ese nombre; si usás otro, cambialo o seteá
   `VITE_BASE=/tu-repo/`).
2. En **Settings → Pages**, elegí *Source: GitHub Actions*.
3. Pusheá a `main`. La app queda en `https://<usuario>.github.io/boulder-planner/`.

## Próximos pasos

- Envolver con **Capacitor** para iOS/Android reusando este build.
- **Profundidad 3D**: cámara perspectiva, presas con Z y solver Verlet en 3D
  (el solver ya está pensado para generalizar agregando el eje Z).

## Notas

El modelo de equilibrio (`src/physics/centerOfMass.ts`) es una **heurística v1**:
base de apoyo horizontal entre contactos, penalización por error del COM y aviso
de barn-door. Es explicable y suficiente para planear, pero no es un modelo
biomecánico completo.
