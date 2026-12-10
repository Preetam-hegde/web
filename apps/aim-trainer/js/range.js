"use strict";

/* The 3D practice range: camera, bots, cover and hit detection. Units are metres. */

const EYE_HEIGHT = 1.6;
const VERTICAL_FOV = 70.53; // 103° horizontal on a 16:9 screen, the same as Valorant
const OUTLINE_COLORS = { red: 0xff2438, yellow: 0xffe100, purple: 0xb42bff };

class Range {
	constructor(host) {
		this.renderer = new THREE.WebGLRenderer({
			antialias: true,
			powerPreference: "high-performance",
		});
		host.appendChild(this.renderer.domElement);

		this.scene = new THREE.Scene();
		this.scene.background = new THREE.Color(0xc3cfd4);
		this.camera = new THREE.PerspectiveCamera(VERTICAL_FOV, 1, 0.1, 200);
		this.camera.rotation.order = "YXZ";
		this.raycaster = new THREE.Raycaster();
		this.screenCentre = new THREE.Vector2(0, 0);
		this.bots = [];
		this.covers = [];

		this.buildRoom();
		this.buildAssets();
		this.resetView();
		this.resize();
	}

	addBox(width, height, depth, colour, x, y, z) {
		const mesh = new THREE.Mesh(
			new THREE.BoxGeometry(width, height, depth),
			new THREE.MeshLambertMaterial({ color: colour }),
		);
		mesh.position.set(x, y, z);
		this.scene.add(mesh);
		return mesh;
	}

	buildRoom() {
		this.scene.add(new THREE.HemisphereLight(0xffffff, 0x4d5a63, 0.95));
		const sun = new THREE.DirectionalLight(0xffffff, 0.35);
		sun.position.set(4, 10, 6);
		this.scene.add(sun);

		this.addBox(48, 0.1, 48, 0x76838c, 0, -0.05, -14);
		const grid = new THREE.GridHelper(48, 24, 0x66737c, 0x66737c);
		grid.position.set(0, 0.005, -14);
		this.scene.add(grid);

		this.addBox(48, 8, 0.4, 0x97a5ae, 0, 4, -30);
		this.addBox(0.4, 8, 48, 0x8998a1, -22, 4, -14);
		this.addBox(0.4, 8, 48, 0x8998a1, 22, 4, -14);

		// A stripe at eye level: keep the crosshair on it and you are at head height.
		this.addBox(44, 0.06, 0.05, 0x5d6b75, 0, EYE_HEIGHT, -29.75);
	}

	buildAssets() {
		this.geometry = {
			head: new THREE.SphereGeometry(0.15, 24, 18),
			torso: new THREE.CylinderGeometry(0.27, 0.19, 0.66, 18),
			leg: new THREE.CylinderGeometry(0.09, 0.07, 0.8, 10),
		};
		this.skin = new THREE.MeshLambertMaterial({ color: 0x1d2832 });
		this.outline = new THREE.MeshBasicMaterial({
			color: OUTLINE_COLORS.red,
			side: THREE.BackSide,
		});
	}

	setOutline(name) {
		this.outline.color.setHex(OUTLINE_COLORS[name] || OUTLINE_COLORS.red);
	}

	// `headY` moves the head off eye level for drills that vary the height.
	addBot({ x, z, headScale = 1, headOnly = false, headY = EYE_HEIGHT }) {
		const group = new THREE.Group();
		const bot = { group, hp: 150, parts: [] };

		const addPart = (geometry, part, px, py, scale, outlineScale) => {
			const mesh = new THREE.Mesh(geometry, this.skin);
			mesh.position.set(px, py, 0);
			mesh.scale.setScalar(scale);
			mesh.userData = { bot, part };
			const edge = new THREE.Mesh(geometry, this.outline);
			edge.scale.set(...outlineScale);
			mesh.add(edge);
			group.add(mesh);
			bot.parts.push(mesh);
		};

		addPart(this.geometry.head, "head", 0, headY, headScale, [1.2, 1.2, 1.2]);
		if (!headOnly) {
			addPart(
				this.geometry.torso,
				"body",
				0,
				headY - 0.15 * headScale - 0.35,
				1,
				[1.12, 1.05, 1.12],
			);
			addPart(this.geometry.leg, "body", -0.11, 0.4, 1, [1.3, 1.03, 1.3]);
			addPart(this.geometry.leg, "body", 0.11, 0.4, 1, [1.3, 1.03, 1.3]);
		}

		group.position.set(x, 0, z);
		this.scene.add(group);
		this.bots.push(bot);
		return bot;
	}

	removeBot(bot) {
		this.scene.remove(bot.group);
		this.bots = this.bots.filter((other) => other !== bot);
	}

	addCover(x, z, width, height) {
		const cover = this.addBox(width, height, 0.4, 0x4e5d68, x, height / 2, z);
		this.covers.push(cover);
		return cover;
	}

	clear() {
		this.bots.forEach((bot) => this.scene.remove(bot.group));
		this.covers.forEach((cover) => {
			this.scene.remove(cover);
			cover.geometry.dispose();
			cover.material.dispose();
		});
		this.bots = [];
		this.covers = [];
	}

	resetView() {
		this.camera.position.set(0, EYE_HEIGHT, 0);
		this.camera.rotation.set(0, 0, 0);
	}

	look(dx, dy, radiansPerCount) {
		const rotation = this.camera.rotation;
		rotation.y -= dx * radiansPerCount;
		rotation.x = Math.min(
			1.5,
			Math.max(-1.5, rotation.x - dy * radiansPerCount),
		);
	}

	// Returns { bot, part } for whatever is under the crosshair right now, or null.
	castShot() {
		// The mouse may have moved since the last frame, so refresh matrices first.
		this.camera.updateMatrixWorld();
		this.scene.updateMatrixWorld();
		this.raycaster.setFromCamera(this.screenCentre, this.camera);

		const targets = this.bots.flatMap((bot) => bot.parts).concat(this.covers);
		const [first] = this.raycaster.intersectObjects(targets, false);
		return first && first.object.userData.bot ? first.object.userData : null;
	}

	// Angle in degrees between the crosshair and a point in the world.
	getAimError(x, y, z) {
		this.camera.updateMatrixWorld();
		const forward = this.camera.getWorldDirection(new THREE.Vector3());
		const toPoint = new THREE.Vector3(x, y, z)
			.sub(this.camera.position)
			.normalize();
		return (forward.angleTo(toPoint) * 180) / Math.PI;
	}

	resize() {
		this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
		this.renderer.setSize(window.innerWidth, window.innerHeight);
		this.camera.aspect = window.innerWidth / window.innerHeight;
		this.camera.updateProjectionMatrix();
	}

	render() {
		this.renderer.render(this.scene, this.camera);
	}
}
