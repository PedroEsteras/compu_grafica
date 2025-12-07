
// <============================================ EJERCICIOS ============================================>
// a) Implementar la función:
//
//      GetModelViewMatrix( translationX, translationY, translationZ, rotationX, rotationY )
//
//    Si la implementación es correcta, podrán hacer rotar la caja correctamente (como en el video). Notar 
//    que esta función no es exactamente la misma que implementaron en el TP4, ya que no recibe por parámetro
//    la matriz de proyección. Es decir, deberá retornar solo la transformación antes de la proyección model-view (MV)
//    Es necesario completar esta implementación para que funcione el control de la luz en la interfaz. 
//    IMPORTANTE: No es recomendable avanzar con los ejercicios b) y c) si este no funciona correctamente. 
//
// b) Implementar los métodos:
//
//      setMesh( vertPos, texCoords, normals )
//      swapYZ( swap )
//      draw( matrixMVP, matrixMV, matrixNormal )
//
//    Si la implementación es correcta, podrán visualizar el objeto 3D que hayan cargado, asi como también intercambiar 
//    sus coordenadas yz. Notar que es necesario pasar las normales como atributo al VertexShader. 
//    La función draw recibe ahora 3 matrices en column-major: 
//
//       * model-view-projection (MVP de 4x4)
//       * model-view (MV de 4x4)
//       * normal transformation (MV_3x3)
//
//    Estas últimas dos matrices adicionales deben ser utilizadas para transformar las posiciones y las normales del 
//    espacio objeto al esapcio cámara. 
//
// c) Implementar los métodos:
//
//      setTexture( img )
//      showTexture( show )
//
//    Si la implementación es correcta, podrán visualizar el objeto 3D que hayan cargado y su textura.
//    Notar que los shaders deberán ser modificados entre el ejercicio b) y el c) para incorporar las texturas.
//  
// d) Implementar los métodos:
//
//      setLightDir(x,y,z)
//      setShininess(alpha)
//    
//    Estas funciones se llaman cada vez que se modifican los parámetros del modelo de iluminación en la 
//    interface. No es necesario transformar la dirección de la luz (x,y,z), ya viene en espacio cámara.
//
// Otras aclaraciones: 
//
//      * Utilizaremos una sola fuente de luz direccional en toda la escena
//      * La intensidad I para el modelo de iluminación debe ser seteada como blanca (1.0,1.0,1.0,1.0) en RGB
//      * Es opcional incorporar la componente ambiental (Ka) del modelo de iluminación
//      * Los coeficientes Kd y Ks correspondientes a las componentes difusa y especular del modelo 
//        deben ser seteados con el color blanco. En caso de que se active el uso de texturas, la 
//        componente difusa (Kd) será reemplazada por el valor de textura. 
//        
// <=====================================================================================================>

// Esta función recibe la matriz de proyección (ya calculada), una 
// traslación y dos ángulos de rotación (en radianes). Cada una de 
// las rotaciones se aplican sobre el eje x e y, respectivamente. 
// La función debe retornar la combinación de las transformaciones 
// 3D (rotación, traslación y proyección) en una matriz de 4x4, 
// representada por un arreglo en formato column-major. 

function GetModelViewMatrix(translationX, translationY, translationZ, rotationX, rotationY )
{
	var rotX = [
		1, 0, 0, 0,
		0, Math.cos(rotationX), Math.sin(rotationX), 0,
		0, -Math.sin(rotationX), Math.cos(rotationX), 0,
		0, 0, 0, 1
	];

	var rotY = [
		Math.cos(rotationY), 0, -Math.sin(rotationY), 0,
		0, 1, 0, 0,
		Math.sin(rotationY), 0, Math.cos(rotationY), 0,
		0, 0, 0, 1
	];
	// Matriz de traslación
	var trans = [
		1, 0, 0, 0,
		0, 1, 0, 0,
		0, 0, 1, 0,
		translationX, translationY, translationZ, 1
	];

	tr_rotx = MatrixMult(trans, rotX)
	mv = MatrixMult(tr_rotx, rotY)
	return mv;
}

// [COMPLETAR] Completar la implementación de esta clase.
// Ayuda: ver la clase BoxDrawer y entender qué hace. 
class MeshDrawer
{
	// El constructor es donde nos encargamos de realizar las inicializaciones necesarias. 
	constructor()
	{
		//inicializaciones

		// 1. Compilamos el programa de shaders
		this.prog = InitShaderProgram( meshVS, meshFS );

		// 2. Obtenemos los IDs de las variables uniformes en los shaders
		this.mvp = gl.getUniformLocation(this.prog, 'mvp');
		this.mv = gl.getUniformLocation(this.prog, 'mv');
		this.nv = gl.getUniformLocation(this.prog, 'nv');
		this.sampler = gl.getUniformLocation(this.prog, 'tex');
		this.lightColor = gl.getUniformLocation(this.prog, 'lightColor');
		this.Ks = gl.getUniformLocation(this.prog, 'Ks');

		this.u_swapYZ = gl.getUniformLocation(this.prog, 'swapYZ');
		this.showTEX = gl.getUniformLocation(this.prog, 'showTEX');

		this.luz = gl.getUniformLocation(this.prog, 'luz');

		this.brillo = gl.getUniformLocation(this.prog, 'brillo');

		// 3. Obtenemos los IDs de los atributos de posición de los vértices en los shaders
		this.vert_pos = gl.getAttribLocation(this.prog, 'pos');
		
		// 4. Obtenemos los IDs de los atributos de textura de los vértices en los shaders
		this.vert_uv  = gl.getAttribLocation(this.prog, 'uv')

		this.norm  = gl.getAttribLocation(this.prog, 'norm')

		// 5. Creamos el buffer para los vertices de posición de la malla
		this.posBuffer = gl.createBuffer();
		
		// 6. Creamos el buffer para las coordenadas de la textura
		this.uvBuffer  = gl.createBuffer();

		this.normalBuffer = gl.createBuffer();

		// 7. Creamos la textura
		this.textura = gl.createTexture();

	}
	
	// Esta función se llama cada vez que el usuario carga un nuevo archivo OBJ.
	// En los argumentos de esta función llegan un areglo con las posiciones 3D de los vértices
	// y un arreglo 2D con las coordenadas de textura. Todos los items en estos arreglos son del tipo float. 
	// Los vértices se componen de a tres elementos consecutivos en el arreglo vertexPos [x0,y0,z0,x1,y1,z1,..,xn,yn,zn]
	// De manera similar, las cooredenadas de textura se componen de a 2 elementos consecutivos y se 
	// asocian a cada vértice en orden. 
	setMesh( vertPos, texCoords, normals )
	{
		this.numTriangles = vertPos.length / 3 / 3;

		//Actualizar el contenido del buffer de vértices
		// 1. Binding y seteo del buffer de vértices de posiciones
		gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuffer);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertPos), gl.STATIC_DRAW);

		// 2. Binding y seteo del buffer de coordenadas de textura
		gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuffer);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(texCoords), gl.STATIC_DRAW);

		gl.bindBuffer(gl.ARRAY_BUFFER, this.normalBuffer);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);

		
	}
	
	// Esta función se llama cada vez que el usuario cambia el estado del checkbox 'Intercambiar Y-Z'
	// El argumento es un boleano que indica si el checkbox está tildado
	swapYZ( swap )
	{
		gl.useProgram(this.prog);
		if (swap){
			gl.uniform1i(this.u_swapYZ,1);
		}else{
			gl.uniform1i(this.u_swapYZ,0);
		}

		DrawScene();
	}
	
	// Esta función se llama para dibujar la malla de triángulos
	// El argumento es la matriz de transformación, la misma matriz que retorna GetModelViewProjection
	draw( matrixMVP, matrixMV, matrixNormal )
	{
		// Completar con lo necesario para dibujar la colección de triángulos en WebGL
		
		// 1. Seleccionamos el shader
		gl.useProgram(this.prog);
		// *** TRANSFORMACION
		// 2. Setear matriz de transformacion
		gl.uniformMatrix4fv(this.mvp, false, matrixMVP);

		gl.uniformMatrix4fv(this.mv, false, matrixMV);

		gl.uniformMatrix3fv(this.nv, false, matrixNormal);

		gl.uniform4f(this.lightColor, 1.0, 1.0, 1.0, 1.0);

		gl.uniform4f(this.Ks, 1.0, 1.0, 1.0, 1.0);

		// *** VERTICES
	    // 3.Binding de los buffers
		gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuffer);
		
		// 4. Habilitamos el atributo de posición de los vértices:
		// O sea, le decimos a la GPU cómo debe leer la data del buffer de posiciones
		// y lo activamos. 
		gl.vertexAttribPointer( this.vert_pos, 3, gl.FLOAT, false, 0, 0 );
		gl.enableVertexAttribArray( this.vert_pos );

		// *** TEXTURAS
		// 5.Binding del buffer de coordenadas de texturas
		gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuffer);

		// 6. Habilitamos el atributo de coordenadas de texturas
		gl.vertexAttribPointer( this.vert_uv, 2, gl.FLOAT, false, 0, 0 );
		gl.enableVertexAttribArray( this.vert_uv );

		gl.bindBuffer(gl.ARRAY_BUFFER, this.normalBuffer);
		gl.vertexAttribPointer( this.norm, 3, gl.FLOAT, false, 0, 0 );
		gl.enableVertexAttribArray( this.norm );

		// 7.  Dibujamos
		// gl.clear( gl.COLOR_BUFFER_BIT );
		gl.drawArrays( gl.TRIANGLES, 0, this.numTriangles * 3 );

	}
	
	// Esta función se llama para setear una textura sobre la malla
	// El argumento es un componente <img> de html que contiene la textura. 
	// Ayuda: ver los slides.
	setTexture( img )
	{
		gl.activeTexture( gl.TEXTURE0 );

		//Binding de la textura y cargo la textura
		gl.bindTexture( gl.TEXTURE_2D, this.textura);
		gl.texImage2D( 	gl.TEXTURE_2D, // Textura 2D
						0, // Mipmap nivel 0
						gl.RGB, // formato (en GPU)
						gl.RGB, // formato del input
						gl.UNSIGNED_BYTE, // tipo
						img // arreglo o <img>
		);

		// Mipmap
		gl.generateMipmap( gl.TEXTURE_2D );

		// Agregamos filtros (probar sacarlo)
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

		// Ahora que la textura ha sido cargada, es necesario que la 
		// pasemos al fragment shader mediante variables uniformes, para que pueda ser usada. 
		// Mando la textura al shader a través del Texture Unit 0
		gl.useProgram(this.prog );
		gl.uniform1i (this.sampler, 0 ); // Unidad 0

	}
	
	// Esta función se llama cada vez que el usuario cambia el estado del checkbox 'Mostrar textura'
	// El argumento es un boleano que indica si el checkbox está tildado
	showTexture( show )
	{
		// Setear variables uniformes en el fragment shader
		gl.useProgram(this.prog);
		if (show){
			gl.uniform1i(this.showTEX,1);
		}else{
			gl.uniform1i(this.showTEX,0);
		}
		DrawScene();
	}
	
	// Este método se llama al actualizar la dirección de la luz desde la interfaz
	setLightDir( x, y, z )
	{		
		// Setear variables uniformes en el fragment shader para especificar la dirección de la luz
	  	gl.useProgram(this.prog);
		// Si tu shader espera un vector normalizado, normalizá acá:
		const len = Math.hypot(x, y, z) || 1.0;
		gl.uniform3f(this.luz, x/len, y/len, z/len);
	}
		
	// Este método se llama al actualizar el brillo del material 
	setShininess( shininess )
	{		
		//Setear variables uniformes en el fragment shader para especificar el brillo.
		gl.useProgram(this.prog);
		gl.uniform1f(this.brillo, shininess);

	}
}



// [COMPLETAR] Calcular iluminación utilizando Blinn-Phong.

// Recordar que: 
// Si declarás las variables pero no las usás, es como que no las declaraste
// y va a tirar error. Siempre va punto y coma al finalizar la sentencia. 
// Las constantes en punto flotante necesitan ser expresadas como x.y, 
// incluso si son enteros: ejemplo, para 4 escribimos 4.0.

// Vertex Shader
var meshVS = `
	precision mediump float;

	attribute vec3 pos;
	attribute vec2 uv;
	attribute vec3 norm;

	uniform mat4 mvp;   // projection * view * model
	uniform mat4 mv;    // view * model
	uniform mat3 nv;    // normal matrix = mat3(transpose(inverse(mv)))
	uniform bool swapYZ;


	varying vec2 texCoord;
	varying vec3 normCoord;   // normal en espacio de view (normalizada)
	varying vec3 vertCoord;   // posición en espacio de view

	void main() {
		// 1) Posición del vértice (posible swap Y<->Z)
		vec3 p = pos;
		if (swapYZ) {
			p = vec3(p.x, p.z, p.y);
		}

		// 2) Normal del vértice (aplicar mismo swap y luego matriz de normales)
		vec3 n = norm;
		if (swapYZ) {
			n = vec3(n.x, n.z, n.y);
		}
		n = normalize(nv * n);

		// 3) Pasar varyings al fragment
		texCoord  = uv;
		normCoord = n;
		vertCoord = (mv * vec4(p, 1.0)).xyz;  // posición en espacio de view

		// 4) Posición final en clip space
		gl_Position = mvp * vec4(p, 1.0);
	}
`;

// Fragment Shader
// Algunas funciones útiles para escribir este shader:
// Dot product: https://thebookofshaders.com/glossary/?search=dot
// Normalize:   https://thebookofshaders.com/glossary/?search=normalize
// Pow:         https://thebookofshaders.com/glossary/?search=pow

var meshFS = `
	precision mediump float;

	uniform vec3 luz;
	uniform float brillo;
	uniform bool showTEX;
	uniform vec4 lightColor;
	uniform vec4 Ks;

	uniform sampler2D tex;
	varying vec2 texCoord;
	varying vec3 normCoord;
	varying vec3 vertCoord;

	void main()
	{		

		// Color difuso
        vec4 kd = vec4(1.0, 1.0, 1.0, 1.0);
        if (showTEX) {
            kd = vec4(texture2D(tex, texCoord).rgb, 1.0);
        }
        
        // Vectores normalizados
        vec3 N = normalize(normCoord);
        vec3 L = normalize(luz);
        vec3 V = normalize(- vertCoord);
        
        // Reflexión de la luz
        vec3 R = reflect(-L, N);

        // Componente difusa
        float diffuse = max(0.0, dot(N, L));

		// Componente especular (solo si hay luz difusa)
        float specular = pow(max(0.0, dot(V, R)), brillo);

		// Blinn-Phong final
        vec4 finalColor = lightColor * (diffuse * kd + specular * Ks);
        
        gl_FragColor = finalColor;
    }
		

		// Primer intento

		
		// vec4 kd = vec4( 1.0, 1.0, 1.0, 1.0 );
		// vec3 r = (2 * (dot(vec3 luz, vec3 normCoord)) * normCoord) - luz;
		// float cos_theta = dot(vec3 normCoord, vec3 luz);
		// float cos_sigma = dot(vec3 vertCoord, vec3 r);
		// if (showTEX){
		// 	vec kd = vec4 (texture2D(tex, texCoord).rgb, 1.0);
		// vec4 vcolor = lightColor * max(0.0, cos_theta)*(kd + ((Ks * pow(float max(0.0,cos_sigma), float brillo)) / cos_theta);


	// 	gl_FragColor = vcolor;
	// }
`;
