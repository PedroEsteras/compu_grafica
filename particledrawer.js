class ParticleDrawer {
    constructor() {
        this.prog = InitShaderProgram(particleVS, particleFS);

        // Uniforms
        this.mvp = gl.getUniformLocation(this.prog, 'mvp');

        // Atributos
        this.posAttrib  = gl.getAttribLocation(this.prog, 'pos');
        this.proxAttrib = gl.getAttribLocation(this.prog, 'aProximity');

        // Buffers
        this.posBuffer  = gl.createBuffer();
        this.proxBuffer = gl.createBuffer();

        this.numParticles = 0;
    }

    setPositions(posArray) {
        this.numParticles = posArray.length / 3;

        gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, posArray, gl.DYNAMIC_DRAW);
    }

    setProximityArray(proxArray) {
        // proxArray debe tener longitud == numParticles
        gl.bindBuffer(gl.ARRAY_BUFFER, this.proxBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, proxArray, gl.DYNAMIC_DRAW);
    }

    draw(matrixMVP) {
        if (this.numParticles === 0) return;

        gl.useProgram(this.prog);
        gl.uniformMatrix4fv(this.mvp, false, matrixMVP);

        // --- atributo posición ---
        gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuffer);
        gl.enableVertexAttribArray(this.posAttrib);
        gl.vertexAttribPointer(this.posAttrib, 3, gl.FLOAT, false, 0, 0);

        // --- atributo proximidad (si existe en el shader) ---
        if (this.proxAttrib >= 0) {
            gl.bindBuffer(gl.ARRAY_BUFFER, this.proxBuffer);
            gl.enableVertexAttribArray(this.proxAttrib);
            gl.vertexAttribPointer(this.proxAttrib, 1, gl.FLOAT, false, 0, 0);
        }

        gl.drawArrays(gl.POINTS, 0, this.numParticles);
    }
}

var particleVS = `
    precision mediump float;

    attribute vec3 pos;
    attribute float aProximity;   // 0 = lejos, 1 = pegada

    uniform mat4 mvp;

    varying float vProximity;

    void main() {
        gl_Position = mvp * vec4(pos, 1.0);
        gl_PointSize = 5.0;
        vProximity = aProximity;
    }
`;

var particleFS = `
    precision mediump float;

    varying float vProximity;

    void main() {
        float t = clamp(vProximity, 0.0, 1.0);

        // Azul lejos, naranja/rojo cerca
        vec3 farColor  = vec3(0.0, 0.2, 1.0);
        vec3 nearColor = vec3(1.0, 0.3, 0.0);

        vec3 col = mix(farColor, nearColor, t);
        gl_FragColor = vec4(col, 1.0);
    }
`;