class ParticleDrawer {
    constructor() {
        this.prog = InitShaderProgram(particleVS, particleFS);
        this.mvp  = gl.getUniformLocation(this.prog, 'mvp');
        this.posAttrib = gl.getAttribLocation(this.prog, 'pos');

        this.buffer = gl.createBuffer();
        this.numParticles = 0;
    }

    setPositions(posArray) {
        this.numParticles = posArray.length / 3;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
        gl.bufferData(gl.ARRAY_BUFFER, posArray, gl.DYNAMIC_DRAW);
    }

    draw(matrixMVP) {
        gl.useProgram(this.prog);
        gl.uniformMatrix4fv(this.mvp, false, matrixMVP);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
        gl.vertexAttribPointer(this.posAttrib, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(this.posAttrib);

        gl.drawArrays(gl.POINTS, 0, this.numParticles);
    }
}

var particleVS = `
    precision mediump float;
    attribute vec3 pos;
    uniform mat4 mvp;

    void main() {
        gl_Position = mvp * vec4(pos, 1.0);
        gl_PointSize = 3.0; // tamaño de la partícula
    }
`;

var particleFS = `
    precision mediump float;
    void main() {
        // Partícula blanca simple (después la podemos colorear por velocidad, etc.)
        gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0);
    }
`;