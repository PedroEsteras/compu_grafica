// Clase que dibuja la caja alrededor de la escena
class BoxDrawer 
{
	constructor()
	{
		// 1. Compilamos el programa de shaders
		this.prog = InitShaderProgram( boxVS, boxFS );
		
		// 2. Obtenemos los IDs de las variables uniformes en los shaders
		this.mvp = gl.getUniformLocation(this.prog, 'mvp');
		this.mv = gl.getUniformLocation(this.prog, 'mv');
		this.nv = gl.getUniformLocation(this.prog, 'nv');
		this.sampler = gl.getUniformLocation(this.prog, 'tex');
		this.lightColor = gl.getUniformLocation(this.prog, 'lightColor');
		this.Ks = gl.getUniformLocation(this.prog, 'Ks');

		this.luz = gl.getUniformLocation(this.prog, 'luz');

		this.brillo = gl.getUniformLocation(this.prog, 'brillo')
		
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

// Vertex Shader
var boxVS = `
	precision mediump float;

	attribute vec3 pos;
	attribute vec2 uv;
	attribute vec3 norm;

	uniform mat4 mvp;   // projection * view * model
	uniform mat4 mv;    // view * model
	uniform mat3 nv;    // normal matrix = mat3(transpose(inverse(mv)))


	varying vec2 texCoord;
	varying vec3 normCoord;   // normal en espacio de view (normalizada)
	varying vec3 vertCoord;   // posición en espacio de view

	void main() {
		// 1) Posición del vértice (posible swap Y<->Z)
		vec3 p = pos;

		// 2) Normal del vértice (aplicar mismo swap y luego matriz de normales)
		vec3 n = norm;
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

var boxFS = `
	precision mediump float;

	uniform vec3 luz;
	uniform float brillo;
	uniform vec4 lightColor;
	uniform vec4 Ks;

	uniform sampler2D tex;
	varying vec2 texCoord;
	varying vec3 normCoord;
	varying vec3 vertCoord;

	void main()
	{		

		// Color difuso
        //vec4 kd = vec4(texture2D(tex, texCoord).rgb, 1.0);
        vec4 kd = vec4(0.0,1.0,0.0,1.0);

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
		//gl_FragColor = vec4(1.0,1.0,1.0,1.0);
    }

`;
