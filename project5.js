// Estructuras globales e inicializaciones
var boxDrawer;          // clase para contener el comportamiento de la caja
var meshDrawer;         // clase para contener el comportamiento de la malla
var canvas, gl;         // canvas y contexto WebGL
var perspectiveMatrix;	// matriz de perspectiva
var particleDrawer;

var rotX=0, rotY=0, transZ=3;

const MAX_PARTICLES = 1000;   // capacidad total del buffer
let activeParticles = 100;    // cantidad que se usa realmente

var particles   = new Float32Array(MAX_PARTICLES * 3);
var velocities  = new Float32Array(MAX_PARTICLES * 3);
var particleAge     = new Float32Array(MAX_PARTICLES);
var particleMaxAge  = new Float32Array(MAX_PARTICLES);

var proximity = new Float32Array(MAX_PARTICLES);

var lastTime = null;

const MIN_LIFE = 1.0;   // segundos
const MAX_LIFE = 3.0;   // podés tunear
// Objeto dentro del túnel (aproximado como esfera)
var objectCenter = [0, 0, 0];
var objectRadius = 0.5;   // valor default; se actualizará al cargar el obj

// Lista de triángulos del objeto para raycasting
// Cada elemento: { v0:[x,y,z], v1:[x,y,z], v2:[x,y,z], n:[nx,ny,nz] }
var objectTriangles = [];

// Offset del objeto en el mundo
var objectOffset = [0.0, 0.0, 1.0]; // mover 0.5 en +Z (ajustás a gusto)

var windSpeed = 1.5; // ahora es variable

// Emisor de partículas (boca del túnel)
var emitterPos  = [0,  -0.25,  -1.2];  // x, y, z (ajustá a ojo)
var emitterDir  = [ 0.0,  0.0,  1.0];  // dirección del viento (ej: +X)

const globalInfluenceFactor = 4.0;   // hasta cuánto alrededor del objeto "importa"
const nearFactor            = 0.60;   // qué tan cerca de la superficie empiezan a doblar

var objectLoaded = false;

const floorY = -0.5;   // AJUSTÁ ESTE VALOR A OJO SEGÚN DONDE VEAS LA PLATAFORMA

// dirección fija de la luz en espacio de cámara
const LIGHT_DIR = [-0.5, 1, -2];

// Funcion de inicialización, se llama al cargar la página
function InitWebGL()
{
	// Inicializamos el canvas WebGL
	canvas = document.getElementById("canvas");
	canvas.oncontextmenu = function() {return false;};
	gl = canvas.getContext("webgl", {antialias: false, depth: true});	
	if (!gl) 
	{
		alert("Imposible inicializar WebGL. Tu navegador quizás no lo soporte.");
		return;
	}
	
	// Inicializar color clear
	gl.clearColor(0.6, 0.6, 0.8, 0.5);
	gl.enable(gl.DEPTH_TEST); // habilitar test de profundidad 

	gl.enable(gl.BLEND);
	gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
	
	// Inicializar los shaders y buffers para renderizar	
	boxDrawer  = new BoxDrawer();
	meshDrawer = new MeshDrawer();
	particleDrawer = new ParticleDrawer();

	// 👉 Luz fija en esquina superior izquierda de la pantalla
	boxDrawer.setLightDir();   // los parámetros se ignoran
	meshDrawer.setLightDir();

	// fijar brillo una vez
	boxDrawer.setShininess();
	meshDrawer.setShininess();
		
	UpdateCanvasSize();
	//Dibujamos el tunel
	var mesh = new ObjMesh();
	mesh.load("Tunel.obj", () => {
		// Esta parte se ejecuta cuando el archivo ya está cargado y parseado
		var box = mesh.getBoundingBox();
		var shift = [
				-(box.min[0]+box.max[0])/2,
				-(box.min[1]+box.max[1])/2,
				-(box.min[2]+box.max[2])/2
			];
			var size = [
				(box.max[0]-box.min[0])/3,
				(box.max[1]-box.min[1])/3,
				(box.max[2]-box.min[2])/3
			];
			var scale = 1/Math.max(size[0], size[1], size[2]);
			mesh.shiftAndScale(shift, scale);

			var buffers = mesh.getVertexBuffers();
			boxDrawer.setMesh(buffers.positionBuffer, buffers.texCoordBuffer, buffers.normalBuffer);

			initParticles();              // 👈 inicializar partículas
        	lastTime = performance.now(); // para dt

			DrawScene(); // ahora sí, todo listo
		});
}

function animate() {
    DrawScene();
    requestAnimationFrame(animate);
}

// Funcion para actualizar el tamaño de la ventana cada vez que se hace resize
function UpdateCanvasSize()
{
	// 1. Calculamos el nuevo tamaño del viewport
	canvas.style.width  = "100%";
	canvas.style.height = "100%";

	const pixelRatio = window.devicePixelRatio || 1;
	canvas.width  = pixelRatio * canvas.clientWidth;
	canvas.height = pixelRatio * canvas.clientHeight;

	const width  = (canvas.width  / pixelRatio);
	const height = (canvas.height / pixelRatio);

	canvas.style.width  = width  + 'px';
	canvas.style.height = height + 'px';
	
	// 2. Lo seteamos en el contexto WebGL
	gl.viewport( 0, 0, canvas.width, canvas.height );

	// 3. Cambian las matrices de proyección, hay que actualizarlas
	UpdateProjectionMatrix();
}

// Calcula la matriz de perspectiva (column-major)
function ProjectionMatrix( c, z, fov_angle=60 )
{
	var r = c.width / c.height;
	var n = (z - 1.74);
	const min_n = 0.001;
	if ( n < min_n ) n = min_n;
	var f = (z + 1.74);;
	var fov = 3.145 * fov_angle / 180;
	var s = 1 / Math.tan( fov/2 );
	return [
		s/r, 0, 0, 0,
		0, s, 0, 0,
		0, 0, (n+f)/(f-n), 1,
		0, 0, -2*n*f/(f-n), 0
	];
}

// Devuelve la matriz de perspectiva (column-major)
function UpdateProjectionMatrix()
{
	perspectiveMatrix = ProjectionMatrix( canvas, transZ );
}

function DrawScene()
{
    const now = performance.now();
    let dt = (lastTime !== null ? (now - lastTime) / 1000.0 : 0.016);
    lastTime = now;

    updateParticles(dt);

    var mv  = GetModelViewMatrix(0, 0, transZ, rotX, rotY);
    var mvp = MatrixMult(perspectiveMatrix, mv);
    var nrmTrans = [ mv[0],mv[1],mv[2], mv[4],mv[5],mv[6], mv[8],mv[9],mv[10] ];

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // -----------------------------------------
    // 1) OBJETOS SÓLIDOS — SIN BLENDING
    // -----------------------------------------
    gl.disable(gl.BLEND);

    boxDrawer.draw(mvp, mv, nrmTrans);
    meshDrawer.draw(mvp, mv, nrmTrans);

    // -----------------------------------------
    // 2) PARTÍCULAS — CON BLENDING
    // -----------------------------------------
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    particleDrawer.setPositions(particles.subarray(0, activeParticles * 3));
    particleDrawer.setProximityArray(proximity.subarray(0, activeParticles));
    particleDrawer.draw(mvp);

    // (Opcional) apagar blending por prolijidad
    gl.disable(gl.BLEND);
}

// Función que compila los shaders que se le pasan por parámetro (vertex & fragment shaders)
// Recibe los strings de cada shader y retorna un programa
function InitShaderProgram( vsSource, fsSource, wgl=gl )
{
	// Función que compila cada shader individualmente
	const vs = CompileShader( wgl.VERTEX_SHADER,   vsSource, wgl );
	const fs = CompileShader( wgl.FRAGMENT_SHADER, fsSource, wgl );

	// Crea y linkea el programa 
	const prog = wgl.createProgram();
	wgl.attachShader(prog, vs);
	wgl.attachShader(prog, fs);
	wgl.linkProgram(prog);

	if (!wgl.getProgramParameter(prog, wgl.LINK_STATUS)) 
	{
		alert('No se pudo inicializar el programa: ' + wgl.getProgramInfoLog(prog));
		return null;
	}
	return prog;
}

// Función para compilar shaders, recibe el tipo (gl.VERTEX_SHADER o gl.FRAGMENT_SHADER)
// y el código en forma de string. Es llamada por InitShaderProgram()
function CompileShader( type, source, wgl=gl )
{
	// Creamos el shader
	const shader = wgl.createShader(type);

	// Lo compilamos
	wgl.shaderSource(shader, source);
	wgl.compileShader(shader);

	// Verificamos si la compilación fue exitosa
	if (!wgl.getShaderParameter( shader, wgl.COMPILE_STATUS) ) 
	{
		alert('Ocurrió un error durante la compilación del shader:' + wgl.getShaderInfoLog(shader));
		wgl.deleteShader(shader);
		return null;
	}

	return shader;
}

// Multiplica 2 matrices y devuelve A*B.
// Los argumentos y el resultado son arreglos que representan matrices en orden column-major
function MatrixMult( A, B )
{
	var C = [];
	for ( var i=0; i<4; ++i ) 
	{
		for ( var j=0; j<4; ++j ) 
		{
			var v = 0;
			for ( var k=0; k<4; ++k ) 
			{
				v += A[j+4*k] * B[k+4*i];
			}

			C.push(v);
		}
	}
	return C;
}

// ======== Funciones para el control de la interfaz ========

// Al cargar la página
window.onload = function() 
{
	InitWebGL();
	

	// Evento de zoom (ruedita)
	canvas.zoom = function( s ) 
	{
		transZ *= s/canvas.height + 1;
		UpdateProjectionMatrix();
		DrawScene();
	}
	canvas.onwheel = function() { canvas.zoom(0.3*event.deltaY); }

	// Evento de click 
	canvas.onmousedown = function() 
	{
		var cx = event.clientX;
		var cy = event.clientY;
		if ( event.ctrlKey ) 
		{
			canvas.onmousemove = function() 
			{
				canvas.zoom(5*(event.clientY - cy));
				cy = event.clientY;
			}
		}
		else 
		{   
			// Si se mueve el mouse, actualizo las matrices de rotación
			canvas.onmousemove = function() 
			{
				rotY += (cx - event.clientX)/canvas.width*5;
				rotX += (cy - event.clientY)/canvas.height*5;
				cx = event.clientX;
				cy = event.clientY;
				UpdateProjectionMatrix();
				DrawScene();
			}
		}
	}

	// Evento soltar el mouse
	canvas.onmouseup = canvas.onmouseleave = function() 
	{
		canvas.onmousemove = null;
	}
	
	
	// Dibujo la escena
	animate();
};

// Evento resize
function WindowResize()
{
	UpdateCanvasSize();
	DrawScene();
}

// Control de la calesita de rotación



// Control de intercambiar y-z
function SwapYZ( param )
{
	meshDrawer.swapYZ( param.checked );
	DrawScene();
}



// Cargar archivo obj
function LoadObj( param )
{
    if ( param.files && param.files[0] ) 
    {
        var reader = new FileReader();
        reader.onload = function(e) 
        {
            var mesh = new ObjMesh;
            mesh.parse( e.target.result );
            var box = mesh.getBoundingBox();

            var shift = [
                -(box.min[0]+box.max[0])/2,
                -(box.min[1]+box.max[1])/2,
                -(box.min[2]+box.max[2])/2
            ];
            var size = [
                (box.max[0]-box.min[0]),
                (box.max[1]-box.min[1]),
                (box.max[2]-box.min[2])
            ];
            var maxSize = Math.max( size[0], size[1], size[2] );
            var scale = 1/maxSize;

            mesh.shiftAndScale( shift, scale );

			// 2) APLICAR OFFSET EN MUNDO (por ejemplo, correr hacia +Z)
            for (let i = 0; i < mesh.vpos.length; i++) {
                mesh.vpos[i][0] += objectOffset[0];
                mesh.vpos[i][1] += objectOffset[1];
                mesh.vpos[i][2] += objectOffset[2];
            }
            var buffers = mesh.getVertexBuffers();
            meshDrawer.setMesh( buffers.positionBuffer, buffers.texCoordBuffer, buffers.normalBuffer );

            // Objeto centrado y normalizado
            objectCenter = objectOffset.slice();  // o [0,0,0] si no usás offset
            objectRadius = 0.5;  // aprox; sólo para culling rápido

			// 👇 muy importante
			objectLoaded = true;

            // ⚠️ Nuevo: construir lista de triángulos para raycasting
            buildObjectTriangles(buffers.positionBuffer);

            DrawScene();
        }
        reader.readAsText( param.files[0] );
    }
}
// Cargar textura
function LoadTexture( param )
{
	if ( param.files && param.files[0] ) 
	{
		var reader = new FileReader();
		reader.onload = function(e) 
		{
			var img = document.getElementById('texture-img');
			img.onload = function() 
			{
				meshDrawer.setTexture( img );
				boxDrawer.setTexture( img )
				DrawScene();
			}
			img.src = e.target.result;
		};
		reader.readAsDataURL( param.files[0] );
	}
}


// Control de la velocidad del viento (slider)
function SetWindSpeed(param) {
    // El slider va de 5 a 30 → lo pasamos a 0.5–3.0
    windSpeed = param.value / 10.0;
    document.getElementById('windspeed-value').innerText = windSpeed.toFixed(1);
}

// Control de la cantidad de partículas (slider)
function SetParticleCount(param) {
    activeParticles = parseInt(param.value);
    document.getElementById('particles-value').innerText = activeParticles;

    // Re-inicializamos todas para que la distribución quede prolija
    initParticles();
}

function initParticles() {
    for (let i = 0; i < activeParticles; i++) {
        respawnParticle(i, true);
    }
}

function respawnParticle(i, initial=false) {
    const idx = 3 * i;

    // Vida máxima aleatoria
    particleMaxAge[i] = MIN_LIFE + Math.random() * (MAX_LIFE - MIN_LIFE);

    // Edad inicial
    // - si es el primer frame, la arrancamos en un punto aleatorio de su vida
    //   para distribuir partículas a lo largo del chorro
    // - si es un respawn normal, arranca en 0
    particleAge[i] = initial ? Math.random() * particleMaxAge[i] : 0.0;

	 // ✔ ESCAPE RADIAL CIRCULAR
    const R = 0.20;              // radio del chorro
    const angle = Math.random() * 2 * Math.PI;
    const radius = Math.sqrt(Math.random()) * R; // distribución uniforme en círculo

	const dx = Math.cos(angle) * radius;
    const dy = Math.sin(angle) * radius;

    particles[idx + 0] = emitterPos[0] + dx;
    particles[idx + 1] = emitterPos[1] + dy;
    particles[idx + 2] = emitterPos[2];

    // velocidad base
    velocities[idx + 0] = emitterDir[0] * windSpeed;
    velocities[idx + 1] = emitterDir[1] * windSpeed;
    velocities[idx + 2] = emitterDir[2] * windSpeed;

    // Si es inicial, las adelantamos un poco en el flujo
    if (initial) {
        const advTime = particleAge[i]; // “lo que ya vivió”
        particles[idx + 0] += emitterDir[0] * windSpeed * advTime;
        particles[idx + 1] += emitterDir[1] * windSpeed * advTime;
        particles[idx + 2] += emitterDir[2] * windSpeed * advTime;
    }
}



function campoDeViento(px, py, pz) {
    const baseDir = normVec3(emitterDir);
    const vbx = baseDir[0] * windSpeed;
    const vby = baseDir[1] * windSpeed;
    const vbz = baseDir[2] * windSpeed;

    // ⚠️ Si no hay objeto cargado → viento recto SIEMPRE
    if (!objectLoaded) {
        return [vbx, vby, vbz];
    }

    const dxC = px - objectCenter[0];
    const dyC = py - objectCenter[1];
    const dzC = pz - objectCenter[2];
    const distCenter = Math.sqrt(dxC*dxC + dyC*dyC + dzC*dzC);

    const globalInfluence = objectRadius * globalInfluenceFactor;
    if (distCenter > globalInfluence || objectTriangles.length === 0) {
        return [vbx, vby, vbz];
    }

    // rayo en dirección del flujo
    const orig = [px, py, pz];
    const dir  = baseDir;
    const maxRayDist = objectRadius * nearFactor;

    const hit = intersectRayObject(orig, dir, maxRayDist);

    // 👇 IMPORTANTE: si NO hay triángulo cerca del rayo, NO desviamos
    if (!hit || hit.t > maxRayDist) {
        return [vbx, vby, vbz];
    }

    // Ya estamos CERCA de la superficie → desviar alrededor
    const N = normVec3(hit.normal);

    // Descomponer velocidad base en normal + tangencial
    const vn  = vbx*N[0] + vby*N[1] + vbz*N[2];   // componente normal
    const vnx = vn * N[0];
    const vny = vn * N[1];
    const vnz = vn * N[2];

    let vtx = vbx - vnx; // parte tangencial (paralela a la superficie)
    let vty = vby - vny;
    let vtz = vbz - vnz;

    // Factor de "cercanía" a la colisión: hit.t pequeño => muy cerca
    const tNorm = Math.max(0.0, Math.min(1.0, 1.0 - hit.t / maxRayDist));

    // Queremos matar la componente normal y reforzar la tangencial
    let vx = vtx * (1.0 + 0.5 * tNorm);
    let vy = vty * (1.0 + 0.5 * tNorm);
    let vz = vtz * (1.0 + 0.5 * tNorm);

    // Pequeño empujón radial para ir "rodeando" al objeto
    const away = normVec3([dxC, dyC, dzC]); // vector desde centro hacia la partícula
    const radialBoost = 0.2 * windSpeed * tNorm;
    vx += away[0] * radialBoost;
    vy += away[1] * radialBoost;
    vz += away[2] * radialBoost;

    // -------- BLOQUE PARA EVITAR PARTICULAS ESTANCADAS --------

    // Longitud actual de la velocidad
    let len = Math.hypot(vx, vy, vz);
    if (len < 1e-5) {
        // Si quedó MUY chiquita por alguna combinación rara, usamos directamente el flujo base
        return [vbx, vby, vbz];
    }

    // Queremos que siempre haya al menos un poco de componente hacia adelante
    let baseDot = (vx*baseDir[0] + vy*baseDir[1] + vz*baseDir[2]) / len;
    const minForward = 0.2; // entre 0 y 1, cuánto mínimo componente hacia adelante queremos

    if (baseDot < minForward) {
        // Agregamos algo en la dirección del flujo para empujarla
        const forward = (minForward - baseDot) * len;
        vx += baseDir[0] * forward;
        vy += baseDir[1] * forward;
        vz += baseDir[2] * forward;
        len = Math.hypot(vx, vy, vz);
    }

    // Normalizamos para no cambiar brutalmente la rapidez
    const targetLen = windSpeed;
    vx = vx / len * targetLen;
    vy = vy / len * targetLen;
    vz = vz / len * targetLen;

    // -------- FIN BLOQUE --------

    return [vx, vy, vz];
}

function updateParticles(dt) {
    const maxVisualDist = 0.5; // distancia máxima para pintarlas "calientes"

    for (let i = 0; i < activeParticles; i++) {
        const idx = 3 * i;

        // Actualizar edad
        particleAge[i] += dt;

        // Si pasó su vida útil, respawneamos
        if (particleAge[i] > particleMaxAge[i]) {
            respawnParticle(i, false);
            continue;
        }

        // Posición actual
        let px = particles[idx + 0];
        let py = particles[idx + 1];
        let pz = particles[idx + 2];

        // Campo de viento
        let [vx, vy, vz] = campoDeViento(px, py, pz);

        // Integración (Euler)
        px += vx * dt;
        py += vy * dt;
        pz += vz * dt;

        // --- SUELO ---
        if (py < floorY) {
            py = floorY;

            if (vy < 0.0) {
                vy = -vy * 0.3; // rebote suave
            }

            const fwd = normVec3(emitterDir);
            const vLen = Math.hypot(vx, vy, vz) || 1.0;
            let dotF = (vx*fwd[0] + vy*fwd[1] + vz*fwd[2]) / vLen;
            const minForward = 0.2;

            if (dotF < minForward) {
                const extra = (minForward - dotF) * vLen;
                vx += fwd[0] * extra;
                vy += fwd[1] * extra;
                vz += fwd[2] * extra;
            }
        }

        // --- CORRECCIÓN DE PENETRACIÓN ---
        if (objectLoaded) {
            const dxO = px - objectCenter[0];
            const dyO = py - objectCenter[1];
            const dzO = pz - objectCenter[2];
            const distO = Math.sqrt(dxO*dxO + dyO*dyO + dzO*dzO);

            if (distO < objectRadius) {
                const n = distO > 0.0 
                    ? [dxO/distO, dyO/distO, dzO/distO] 
                    : [0.0, 1.0, 0.0];

                const eps = 0.001;
                px = objectCenter[0] + n[0] * (objectRadius + eps);
                py = objectCenter[1] + n[1] * (objectRadius + eps);
                pz = objectCenter[2] + n[2] * (objectRadius + eps);

                const vDotN = vx*n[0] + vy*n[1] + vz*n[2];
                if (vDotN < 0.0) {
                    vx = vx - vDotN * n[0];
                    vy = vy - vDotN * n[1];
                    vz = vz - vDotN * n[2];
                }

                if (distO < objectRadius * 0.9) {
                    respawnParticle(i, false);
                    continue;
                }
            }
        }
        // --- FIN CORRECCIÓN DE PENETRACIÓN ---

        // 🔥 Proximidad a la malla para el color
        const d = minDistanceToMesh(px, py, pz);
        proximity[i] = 1.0 - Math.min(1.0, d / maxVisualDist);
        // 0  → lejos (azul)
        // 1  → pegada a la superficie (roja)

        // Guardar posición y velocidad actualizadas
        particles[idx + 0] = px;
        particles[idx + 1] = py;
        particles[idx + 2] = pz;

        velocities[idx + 0] = vx;
        velocities[idx + 1] = vy;
        velocities[idx + 2] = vz;

        // Seguridad: si se va muy lejos, reciclarla
        if (Math.abs(px) > 5.0 || Math.abs(py) > 5.0 || Math.abs(pz) > 5.0) {
            respawnParticle(i, false);
        }
    }
}

function subVec3(a, b) {
    return [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
}

function crossVec3(a, b) {
    return [
        a[1]*b[2] - a[2]*b[1],
        a[2]*b[0] - a[0]*b[2],
        a[0]*b[1] - a[1]*b[0]
    ];
}

function dotVec3(a, b) {
    return a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
}

function normVec3(a) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1.0;
    return [a[0]/l, a[1]/l, a[2]/l];
}

// Construir triángulos a partir de un array plano de posiciones
function buildObjectTriangles(posArray) {
    objectTriangles = [];
    for (let i = 0; i < posArray.length; i += 9) {
        const v0 = [posArray[i+0], posArray[i+1], posArray[i+2]];
        const v1 = [posArray[i+3], posArray[i+4], posArray[i+5]];
        const v2 = [posArray[i+6], posArray[i+7], posArray[i+8]];

        const e1 = subVec3(v1, v0);
        const e2 = subVec3(v2, v0);
        const n  = normVec3(crossVec3(e1, e2));

        objectTriangles.push({ v0, v1, v2, n });
    }
}

// Devuelve t de intersección (>=0) o null si no intersecta
function rayTriangleIntersect(orig, dir, tri) {
    const EPS = 1e-6;

    const edge1 = subVec3(tri.v1, tri.v0);
    const edge2 = subVec3(tri.v2, tri.v0);

    const pvec = crossVec3(dir, edge2);
    const det = dotVec3(edge1, pvec);

    if (Math.abs(det) < EPS) return null; // paralelo

    const invDet = 1.0 / det;
    const tvec = subVec3(orig, tri.v0);
    const u = dotVec3(tvec, pvec) * invDet;
    if (u < 0.0 || u > 1.0) return null;

    const qvec = crossVec3(tvec, edge1);
    const v = dotVec3(dir, qvec) * invDet;
    if (v < 0.0 || u + v > 1.0) return null;

    const t = dotVec3(edge2, qvec) * invDet;
    return t >= 0.0 ? t : null;
}

// Busca la intersección más cercana con el objeto
function intersectRayObject(orig, dir, maxDist) {
    let closestT = maxDist;
    let hitNormal = null;

    for (let i = 0; i < objectTriangles.length; i++) {
        const tri = objectTriangles[i];
        const t = rayTriangleIntersect(orig, dir, tri);
        if (t !== null && t < closestT) {
            closestT = t;
            hitNormal = tri.n;
        }
    }

    if (hitNormal === null) return null;

    return { t: closestT, normal: hitNormal };
}

function SetParticleCount(slider) {
    activeParticles = parseInt(slider.value);
    document.getElementById("particles-value").textContent = activeParticles;

    // si aumentamos partículas, hay que inicializar las nuevas
    for (let i = 0; i < activeParticles; i++) {
        if (particleAge[i] === 0 && particleMaxAge[i] === 0) {
            respawnParticle(i, true);
        }
    }

    DrawScene();
}

function pointTriangleDistance(p, tri) {
    // p vec3, tri = {v0, v1, v2}
    const v0 = tri.v0;
    const v1 = tri.v1;
    const v2 = tri.v2;

    // edges
    const e0 = subVec3(v1, v0);
    const e1 = subVec3(v2, v0);
    const v  = subVec3(v0, p);

    const a = dotVec3(e0, e0);
    const b = dotVec3(e0, e1);
    const c = dotVec3(e1, e1);
    const d = dotVec3(e0, v);
    const e = dotVec3(e1, v);

    const det = a * c - b * b;
    let s = b * e - c * d;
    let t = b * d - a * e;

    if (s + t < det) {
        if (s < 0.0) {
            if (t < 0.0) { 
                // region 4
                if (d < 0.0) s = clamp(-d / a, 0.0, 1.0);
                else s = 0.0;
                t = 0.0;
            } else {
                // region 3
                s = 0.0;
                t = clamp(-e / c, 0.0, 1.0);
            }
        } else if (t < 0.0) {
            // region 5
            t = 0.0;
            s = clamp(-d / a, 0.0, 1.0);
        } else {
            // region 0
            const invDet = 1.0 / det;
            s *= invDet;
            t *= invDet;
        }
    } 
    else {
        if (s < 0.0) {
            // region 2
            const tmp0 = b + d;
            const tmp1 = c + e;
            if (tmp1 > tmp0) {
                const numer = tmp1 - tmp0;
                const denom = a - 2 * b + c;
                s = clamp(numer / denom, 0.0, 1.0);
                t = 1 - s;
            } else {
                t = clamp(-e / c, 0.0, 1.0);
                s = 0.0;
            }
        } else if (t < 0.0) {
            // region 6
            t = 0.0;
            s = clamp(-d / a, 0.0, 1.0);
        } else {
            // region 1
            const numer = c + e - b - d;
            const denom = a - 2 * b + c;
            s = clamp(numer / denom, 0.0, 1.0);
            t = 1 - s;
        }
    }

    const closest = [
        v0[0] + e0[0]*s + e1[0]*t,
        v0[1] + e0[1]*s + e1[1]*t,
        v0[2] + e0[2]*s + e1[2]*t
    ];

    const dx = p[0] - closest[0];
    const dy = p[1] - closest[1];
    const dz = p[2] - closest[2];

    return Math.sqrt(dx*dx + dy*dy + dz*dz);
}

function clamp(x, a, b) {
    return Math.min(Math.max(x, a), b);
}

function minDistanceToMesh(px, py, pz) {
    if (!objectLoaded) return 999.0;

    const p = [px, py, pz];
    let minD = 999.0;

    for (let i = 0; i < objectTriangles.length; i++) {
        const d = pointTriangleDistance(p, objectTriangles[i]);
        if (d < minD) minD = d;
    }
    return minD;
}