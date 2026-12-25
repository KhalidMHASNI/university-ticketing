/**
 * The field of tiles behind the landing page: squares and halves of squares on one grid, folded around a star, each at its
 * own slight angle. Light moves over them, nothing else does. One triangle and one small shader, no library.
 */
const vertex = "attribute vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }";

const fragment = `
precision highp float;
uniform vec2 size;
uniform vec2 light;
uniform vec3 star; // centre and unit, in pixels
uniform float time;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  float unit = star.z;
  vec2 pixel = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 p = (pixel - star.xy) / unit;
  vec2 cell = floor(p);
  vec2 q = p - cell - 0.5;
  vec2 middle = cell + 0.5;

  // The star: a square of 2 x 2 units and a diamond of 3, repeated at two sizes
  float ring = abs(middle.x) + abs(middle.y);
  float fold = sign(middle.x * middle.y);
  bool split = mod(ring, 3.0) < 0.5 || hash(cell + 7.0) > 0.52;
  float slope = (q.x * fold + q.y) * 0.70711;
  float side = split ? sign(slope) : 0.0;

  float edge = 0.5 - max(abs(q.x), abs(q.y));
  if (split) edge = min(edge, abs(slope));
  edge *= unit;

  vec2 outward = vec2(sign(middle.x), sign(middle.y));
  vec2 inside = abs(p - q + vec2(fold, 1.0) * side * 0.2);
  float body = step(max(inside.x, inside.y), 4.0) + step(inside.x + inside.y, 6.0);
  float raised = body > 0.5 ? 1.0 : 0.0;

  vec2 id = cell * 3.1 + side;
  float one = hash(id), two = hash(id + 19.7);
  float sway = sin(time * 0.5 + one * 40.0) * 0.06;
  vec3 normal = vec3((one - 0.5) * 0.5 + sway, (two - 0.5) * 0.5 - sway, 1.0);
  normal.xy += vec2(fold, 1.0) * side * 0.12 - outward * raised * 0.1;

  // A soft edge all around, turned to where the edge is
  float bevel = 1.0 - smoothstep(1.2, 4.5, edge);
  vec2 turn = abs(q.x) > abs(q.y) ? vec2(sign(q.x), 0.0) : vec2(0.0, sign(q.y));
  if (split && abs(slope) * unit < edge + 0.01) turn = vec2(fold, 1.0) * -side * 0.7071;
  normal.xy += turn * bevel * (0.4 + raised * 0.5);
  normal = normalize(normal);

  vec3 toLight = vec3(light - pixel, unit * 3.4);
  float far = length(toLight) / unit;
  toLight = normalize(toLight);
  float near = 1.0 / (1.0 + far * far * 0.028);
  float diffuse = max(dot(normal, toLight), 0.0);
  float shine = pow(max(dot(normal, normalize(toLight + vec3(0.0, 0.0, 1.0))), 0.0), 60.0);

  vec3 deep = mix(vec3(0.030, 0.065, 0.265), vec3(0.050, 0.115, 0.430), raised);
  vec3 color = deep * (0.72 + one * 0.3);
  color += vec3(0.080, 0.215, 0.780) * diffuse * near * (0.55 + raised * 0.35);
  color += vec3(0.30, 0.48, 1.0) * shine * near * 0.38;
  color *= mix(0.62 - raised * 0.2, 1.0, smoothstep(0.4, 1.6, edge));
  gl_FragColor = vec4(color, 1.0);
}`;

export interface Tiles {
  /** Where the light should go, in pixels of the page */
  point(x: number, y: number): void;
  play(moving: boolean): void;
  stop(): void;
}

/** Null where the browser cannot draw it: the page has a still picture underneath. */
export function drawTiles(canvas: HTMLCanvasElement, star: () => [number, number, number]): Tiles | null {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
  const program = gl?.createProgram();
  if (!gl || !program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, "at");
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const at = { size: uniform("size"), light: uniform("light"), star: uniform("star"), time: uniform("time") };

  let frame = 0;
  let moving = false;
  let time = 0;
  let last = 0;
  let pointed = -Infinity;
  let target: [number, number] | null = null;
  let light: [number, number] | null = null;

  function draw() {
    const { clientWidth: width, clientHeight: height } = canvas;
    const scale = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      gl!.viewport(0, 0, canvas.width, canvas.height);
    }
    const [x, y, unit] = star();
    // By itself the light goes around the star, slowly
    if (!target || time - pointed > 4) target = [x + Math.cos(time * 0.35 - 2.2) * unit * 5, y + Math.sin(time * 0.35 - 2.2) * unit * 3.4];
    light = light ? [light[0] + (target[0] - light[0]) * 0.07, light[1] + (target[1] - light[1]) * 0.07] : target;
    gl!.uniform2f(at.size, canvas.width, canvas.height);
    gl!.uniform2f(at.light, light[0] * scale, light[1] * scale);
    gl!.uniform3f(at.star, x * scale, y * scale, unit * scale);
    gl!.uniform1f(at.time, time);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }

  function tick(now: number) {
    time += Math.min((now - last) / 1000, 0.1);
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }

  const resized = new ResizeObserver(() => moving || draw());
  resized.observe(canvas);
  return {
    point(x, y) {
      target = [x, y];
      pointed = time;
    },
    play(next) {
      if (next === moving) return;
      moving = next;
      cancelAnimationFrame(frame);
      if (next) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    },
    stop() {
      cancelAnimationFrame(frame);
      resized.disconnect();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
