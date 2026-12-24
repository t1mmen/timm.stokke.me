/**
 * Has a program made, without asking how it went: asking makes the page wait until it is
 * done. `faults` asks.
 */
export function build(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

/** What is wrong with a program, or nothing. */
export function faults(gl: WebGL2RenderingContext, program: WebGLProgram) {
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  const logs = gl.getAttachedShaders(program)?.map(shader => gl.getShaderInfoLog(shader)) ?? [];
  return [gl.getProgramInfoLog(program), ...logs].join('\n') || 'The graphics card is gone.';
}

/** For a picture that can be missed: a program, or nothing when it is wrong. */
export function attempt(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = build(gl, vertex, fragment);
  const wrong = faults(gl, program);
  if (!wrong) return program;
  console.error(wrong);
}
