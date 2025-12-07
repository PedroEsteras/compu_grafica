// Estructuras globales e inicializaciones
var boxDrawer;          // clase para contener el comportamiento de la caja
var meshDrawer;         // clase para contener el comportamiento de la malla
var canvas, gl;         // canvas y contexto WebGL
var perspectiveMatrix;	// matriz de perspectiva
var particleDrawer;

var rotX=0, rotY=0, transZ=3, autorot=0;

const NUM_PARTICLES = 400;

var particles   = new Float32Array(NUM_PARTICLES * 3);
var velocities  = new Float32Array(NUM_PARTICLES * 3);

var particleAge     = new Float32Array(NUM_PARTICLES);
var particleMaxAge  = new Float32Array(NUM_PARTICLES);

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

const windSpeed = 1.5; // ya lo tenías

// Emisor de partículas (boca del túnel)
var emitterPos  = [0,  -0.15,  -1.2];  // x, y, z (ajustá a ojo)
var emitterDir  = [ 0.0,  0.0,  1.0];  // dirección del viento (ej: +X)

const globalInfluenceFactor = 4.0;   // hasta cuánto alrededor del objeto "importa"
const nearFactor            = 0.60;   // qué tan cerca de la superficie empiezan a doblar

var objectLoaded = false;

const floorY = -0.5;   // AJUSTÁ ESTE VALOR A OJO SEGÚN DONDE VEAS LA PLATAFORMA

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
	gl.clearColor(0,0,0,0);
	gl.enable(gl.DEPTH_TEST); // habilitar test de profundidad 
	
	// Inicializar los shaders y buffers para renderizar	
	boxDrawer  = new BoxDrawer();
	meshDrawer = new MeshDrawer();
	particleDrawer = new ParticleDrawer();
	
	UpdateCanvasSize();
	//Dibujamos el tunel
	var mesh = new ObjMesh();
	mesh.load("Tunel5.obj", () => {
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

// Funcion que reenderiza la escena. 
function DrawScene()
{
	// tiempo para delta t
    const now = performance.now();
    let dt = 0.016; // fallback
    if (lastTime !== null) {
        dt = (now - lastTime) / 1000.0;
    }
    lastTime = now;

	updateParticles(dt);
	// 1. Obtenemos las matrices de transformación 
	var mv  = GetModelViewMatrix( 0, 0, transZ, rotX, autorot+rotY );
	var mvp = MatrixMult( perspectiveMatrix, mv );
	
	// 3. Le pedimos a cada objeto que se dibuje a si mismo
	var nrmTrans = [ mv[0],mv[1],mv[2], mv[4],mv[5],mv[6], mv[8],mv[9],mv[10] ];

	// 2. Limpiamos la escena
	gl.clear( gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT );
	boxDrawer.draw( mvp, mv, nrmTrans  );
	meshDrawer.draw( mvp, mv, nrmTrans );

	// Enviar posiciones actualizadas al GPU y dibujar partículas
    particleDrawer.setPositions(particles);
    particleDrawer.draw(mvp);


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

var showBox;  // boleano para determinar si se debe o no mostrar la caja

// Al cargar la página
window.onload = function() 
{
	showBox = document.getElementById('show-box');
	InitWebGL();
	
	// Componente para la luz
	lightView = new LightView();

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
	
	SetShininess( document.getElementById('shininess-exp') );
	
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
var timer;
function AutoRotate( param )
{
	// Si hay que girar...
	if ( param.checked ) 
	{
		// Vamos rotando una cantiad constante cada 30 ms
		timer = setInterval( function() 
		{
				var v = document.getElementById('rotation-speed').value;
				autorot += 0.0005 * v;
				if ( autorot > 2*Math.PI ) autorot -= 2*Math.PI;

				// Reenderizamos
				DrawScene();
			}, 30
		);
		document.getElementById('rotation-speed').disabled = false;
	} 
	else 
	{
		clearInterval( timer );
		document.getElementById('rotation-speed').disabled = true;
	}
}

// Control de textura visible
function ShowTexture( param )
{
	meshDrawer.showTexture( param.checked );
	DrawScene();
}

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

// Setear Intensidad
function SetShininess( param )
{
	var exp = param.value;
	var s = Math.pow(10,exp/25);
	document.getElementById('shininess-value').innerText = s.toFixed( s < 10 ? 2 : 0 );
	meshDrawer.setShininess(s);
	boxDrawer.setShininess(s)
	DrawScene();
}

function initParticles() {
    for (let i = 0; i < NUM_PARTICLES; i++) {
        respawnParticle(i, true);  // 👈 importante el true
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
    for (let i = 0; i < NUM_PARTICLES; i++) {
        const idx = 3 * i;

        // Actualizar edad
        particleAge[i] += dt;

        // Si pasó su vida útil, respawneamos
        if (particleAge[i] > particleMaxAge[i]) {
            respawnParticle(i, false);
            continue;
        }

        let px = particles[idx + 0];
        let py = particles[idx + 1];
        let pz = particles[idx + 2];

        // Campo de viento
        let [vx, vy, vz] = campoDeViento(px, py, pz);

        // Integración (Euler)
        px += vx * dt;
        py += vy * dt;
        pz += vz * dt;

		// --- NUEVO: EVITAR QUE BAJEN DEL SUELO --- //
		if (py < floorY) {
			py = floorY;
				// si la velocidad apunta hacia abajo, la frenamos o la rebotamos suavemente
			if (vy < 0.0) {
				vy = 0.0;  // al ras del piso, sin seguir bajando
				// o si querés un pequeño rebote:					// vy = -vy * 0.3;
			}
		}

		// --- CORRECCIÓN DE PENETRACIÓN --- //
		// Reemplazamos la corrección esférica por una prueba punto-en-malla.
		// Si el punto quedó realmente dentro del mesh (no solo dentro de la
		// esfera de culling), lo respawneamos. Esto evita expulsar partículas
		// que pasan por huecos (como el centro de un donut).
		if (objectLoaded) {
			if (pointInsideMesh([px, py, pz])) {
				respawnParticle(i, false);
				continue;
			}
		}
		// --- FIN CORRECCIÓN DE PENETRACIÓN --- //

        particles[idx + 0] = px;
        particles[idx + 1] = py;
        particles[idx + 2] = pz;

        // (Opcional) si querés guardar la última vel
        velocities[idx + 0] = vx;
        velocities[idx + 1] = vy;
        velocities[idx + 2] = vz;

        // Filtro de seguridad por si alguna se va muy lejos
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
	// también calculamos bounding box y bounding sphere para el objeto
	let minX = Infinity, minY = Infinity, minZ = Infinity;
	let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

	for (let i = 0; i < posArray.length; i += 9) {
		const v0 = [posArray[i+0], posArray[i+1], posArray[i+2]];
		const v1 = [posArray[i+3], posArray[i+4], posArray[i+5]];
		const v2 = [posArray[i+6], posArray[i+7], posArray[i+8]];

		const e1 = subVec3(v1, v0);
		const e2 = subVec3(v2, v0);
		const n  = normVec3(crossVec3(e1, e2));

		objectTriangles.push({ v0, v1, v2, n });

		// actualizar bbox
		const verts = [v0, v1, v2];
		for (const v of verts) {
			if (v[0] < minX) minX = v[0];
			if (v[1] < minY) minY = v[1];
			if (v[2] < minZ) minZ = v[2];
			if (v[0] > maxX) maxX = v[0];
			if (v[1] > maxY) maxY = v[1];
			if (v[2] > maxZ) maxZ = v[2];
		}
	}

	if (minX !== Infinity) {
		// Calcular radio como máxima distancia desde el (actual) objectCenter
		// hasta cualquier vértice. No reasignamos objectCenter aquí para no
		// interferir con la posición definida al cargar el OBJ.
		let maxDist = 0.0;
		for (let i = 0; i < posArray.length; i += 3) {
			const vx = posArray[i+0] - objectCenter[0];
			const vy = posArray[i+1] - objectCenter[1];
			const vz = posArray[i+2] - objectCenter[2];
			const d = Math.hypot(vx, vy, vz);
			if (d > maxDist) maxDist = d;
		}
		objectRadius = maxDist;
	}
}

// Devuelve true si el punto está contenido dentro del mesh (paridad de raycast)
function pointInsideMesh(pt) {
	// dirección del rayo (evitar ejes alineados para reducir degenerados)
	const dir = normVec3([1.0, 0.37, 0.23]);
	// origin ligeramente desplazado para evitar empezar sobre la superficie
	const EPS = 1e-6;
	const orig = [ pt[0] + dir[0]*EPS, pt[1] + dir[1]*EPS, pt[2] + dir[2]*EPS ];

	let count = 0;
	for (let i = 0; i < objectTriangles.length; i++) {
		const tri = objectTriangles[i];
		const t = rayTriangleIntersect(orig, dir, tri);
		if (t !== null) {
			if (t > 0) count++;
		}
	}

	const parity = (count % 2) === 1;

	if (!parity) return false;

	// Comprobación adicional: si la distancia mínima al mesh es grande,
	// probablemente estamos en un hueco (p. ej. centro del donut). Sólo
	// consideramos "dentro" si estamos suficientemente cerca de la malla.
	let minDist = Infinity;
	for (let i = 0; i < objectTriangles.length; i++) {
		const tri = objectTriangles[i];
		const d = pointToTriangleDistance(pt, tri);
		if (d < minDist) minDist = d;
		if (minDist <= 0.001) break; // ya muy cerca
	}

	// umbral: si estamos más lejos que esto, no contamos como dentro
	const INSIDE_DIST_THRESHOLD = 0.02; // ajustar según escala del modelo
	return minDist <= INSIDE_DIST_THRESHOLD;
}

// Distancia mínima entre un punto y un triángulo (en 3D)
function pointToTriangleDistance(p, tri) {
	// Basado en: David Eberly / standard algorithm
	const a = tri.v0; const b = tri.v1; const c = tri.v2;

	// vectores
	const ab = subVec3(b, a);
	const ac = subVec3(c, a);
	const ap = subVec3(p, a);

	const d1 = dotVec3(ab, ap);
	const d2 = dotVec3(ac, ap);
	if (d1 <= 0 && d2 <= 0) return Math.hypot(ap[0], ap[1], ap[2]); // vertex region A

	// check vertex region B
	const bp = subVec3(p, b);
	const d3 = dotVec3(ab, bp);
	const d4 = dotVec3(ac, bp);
	if (d3 >= 0 && d4 <= d3) return Math.hypot(bp[0], bp[1], bp[2]);

	// edge region AB
	const vc = d1*d4 - d3*d2;
	if (vc <= 0 && d1 >= 0 && d3 <= 0) {
		const v = d1 / (d1 - d3);
		const proj = [ a[0] + v*ab[0], a[1] + v*ab[1], a[2] + v*ab[2] ];
		const diff = subVec3(p, proj);
		return Math.hypot(diff[0], diff[1], diff[2]);
	}

	// vertex region C
	const cp = subVec3(p, c);
	const d5 = dotVec3(ab, cp);
	const d6 = dotVec3(ac, cp);
	if (d6 >= 0 && d5 <= d6) return Math.hypot(cp[0], cp[1], cp[2]);

	// edge region AC
	const vb = d5*d2 - d1*d6;
	if (vb <= 0 && d2 >= 0 && d6 <= 0) {
		const w = d2 / (d2 - d6);
		const proj = [ a[0] + w*ac[0], a[1] + w*ac[1], a[2] + w*ac[2] ];
		const diff = subVec3(p, proj);
		return Math.hypot(diff[0], diff[1], diff[2]);
	}

	// edge region BC
	const va = d3*d6 - d5*d4;
	if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
		const bc = subVec3(c, b);
		const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
		const proj = [ b[0] + w*bc[0], b[1] + w*bc[1], b[2] + w*bc[2] ];
		const diff = subVec3(p, proj);
		return Math.hypot(diff[0], diff[1], diff[2]);
	}

	// inside face region. Compute distance to plane
	const normal = tri.n; // assumed normalized
	const dist = Math.abs(dotVec3(ap, normal));
	return dist;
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
		// Ignorar triángulos cuya normal apunta en la misma
		// dirección que el rayo (son "back-facing"). Esto
		// permite que el flujo atraviese cavidades o huecos
		// internos: si el triángulo está orientado hacia
		// adelante respecto al rayo, lo saltamos.
		const faceDot = dotVec3(dir, tri.n);
		if (faceDot >= 0.0) continue;

		const t = rayTriangleIntersect(orig, dir, tri);
		if (t !== null && t < closestT) {
			closestT = t;
			hitNormal = tri.n;
		}
    }

    if (hitNormal === null) return null;

    return { t: closestT, normal: hitNormal };
}