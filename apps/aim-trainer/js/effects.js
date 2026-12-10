"use strict";

/* What you see in the range when a bullet leaves the gun: tracers, impacts and deaths. */

const GRAVITY = 9.8;
const MAX_MARKS = 40;

class Effects {
	constructor(range) {
		this.range = range;
		this.items = [];
		this.marks = [];
		this.showTracers = true;

		this.cube = new THREE.BoxGeometry(1, 1, 1);
		this.disc = new THREE.CircleGeometry(1, 12);
		this.sparkSkin = new THREE.MeshBasicMaterial({ color: 0xffc23d });
		this.hitSkin = new THREE.MeshBasicMaterial({ color: 0xffffff });
		this.shardSkin = new THREE.MeshBasicMaterial({ color: 0xff2438 });
		this.markSkin = new THREE.MeshBasicMaterial({
			color: 0x0f1d29,
			transparent: true,
			opacity: 0.85,
		});
	}

	add(life, tick, done) {
		this.items.push({ age: 0, life, tick, done });
	}

	update(dt) {
		for (let i = this.items.length - 1; i >= 0; i--) {
			const item = this.items[i];
			item.age += dt;
			if (item.age < item.life) {
				item.tick?.(item.age / item.life, dt);
				continue;
			}
			item.done?.();
			this.items.splice(i, 1);
		}
	}

	clear() {
		this.items.forEach((item) => item.done?.());
		this.items = [];
		this.marks = [];
	}

	fire(point) {
		if (this.showTracers) this.tracer(point);
	}

	tracer(point) {
		// Streaks start just below and right of your view, where a muzzle would be.
		const start = this.range.camera.localToWorld(
			new THREE.Vector3(0.18, -0.16, -0.7),
		);
		const direction = point.clone().sub(start);
		const distance = direction.length();
		if (distance < 2) return;
		// Begin a metre out, otherwise the streak fills the screen near the camera.
		start.addScaledVector(direction.normalize(), 1);

		const material = new THREE.MeshBasicMaterial({
			color: 0xfff0b8,
			transparent: true,
			depthWrite: false,
		});
		const streak = new THREE.Mesh(this.cube, material);
		streak.scale.set(0.012, 0.012, distance - 1);
		streak.position.copy(start).add(point).multiplyScalar(0.5);
		streak.lookAt(point);
		this.range.scene.add(streak);
		this.add(
			0.09,
			(t) => (material.opacity = 1 - t),
			() => {
				this.range.scene.remove(streak);
				material.dispose();
			},
		);
	}

	// Bullet hole and sparks on a wall, the floor or cover.
	impact(point, normal) {
		const mark = new THREE.Mesh(this.disc, this.markSkin);
		const distance = point.distanceTo(this.range.camera.position);
		mark.scale.setScalar(Math.max(0.035, distance * 0.0045));
		mark.position.copy(point).addScaledVector(normal, 0.015);
		mark.lookAt(point.clone().add(normal));
		this.range.scene.add(mark);
		this.marks.push(mark);
		if (this.marks.length > MAX_MARKS) {
			this.range.scene.remove(this.marks.shift());
		}
		this.add(5, null, () => this.range.scene.remove(mark));
		this.burst(point, normal, this.sparkSkin, 7, 3, 0.05, 0.28);
	}

	burst(point, direction, material, count, speed, size, life) {
		for (let i = 0; i < count; i++) {
			const piece = new THREE.Mesh(this.cube, material);
			piece.scale.setScalar(size);
			piece.position.copy(point);
			const velocity = new THREE.Vector3(
				Math.random() - 0.5,
				Math.random() - 0.5,
				Math.random() - 0.5,
			)
				.multiplyScalar(speed * 1.4)
				.addScaledVector(direction, speed * Math.random());
			this.range.scene.add(piece);
			this.add(
				life * (0.6 + Math.random() * 0.4),
				(t, dt) => {
					velocity.y -= GRAVITY * dt;
					piece.position.addScaledVector(velocity, dt);
					piece.scale.setScalar(size * (1 - t));
				},
				() => this.range.scene.remove(piece),
			);
		}
	}

	// The part that was hit blinks white and throws a few chips back at you.
	splash(shot, isHead) {
		const { mesh, point } = shot;
		mesh.material = this.hitSkin;
		this.add(0.06, null, () => (mesh.material = this.range.skin));
		const back = this.range.camera.position.clone().sub(point).normalize();
		const material = isHead ? this.shardSkin : this.hitSkin;
		this.shardSkin.color.copy(this.range.outline.color);
		this.burst(point, back, material, isHead ? 8 : 4, 2.5, 0.045, 0.3);
	}

	// The bot topples away from you. A headshot also knocks the head clean off.
	death(bot, isHead) {
		const { scene, camera } = this.range;
		this.range.detachBot(bot);
		const { group, parts } = bot;
		const head = parts[0];
		head.material = this.range.skin;
		group.lookAt(camera.position.x, 0, camera.position.z);
		group.updateMatrixWorld();

		if (isHead || parts.length === 1) {
			const position = head.getWorldPosition(new THREE.Vector3());
			const away = position.clone().sub(camera.position).setY(0).normalize();
			const velocity = away
				.multiplyScalar(2.5)
				.add(new THREE.Vector3((Math.random() - 0.5) * 2, 3.2, 0));
			const size = head.scale.x;
			scene.attach(head);
			this.add(
				0.6,
				(t, dt) => {
					velocity.y -= GRAVITY * dt;
					head.position.addScaledVector(velocity, dt);
					head.rotation.x -= dt * 14;
					head.scale.setScalar(size * (1 - t * 0.75));
				},
				() => scene.remove(head),
			);
			this.shardSkin.color.copy(this.range.outline.color);
			const up = new THREE.Vector3(0, 1, 0);
			this.burst(position, up, this.shardSkin, 16, 3.5, 0.065, 0.55);
		}

		const upright = group.quaternion.clone();
		const tip = new THREE.Quaternion();
		const axis = new THREE.Vector3(1, 0, 0);
		this.add(
			0.55,
			(t) => {
				const fall = Math.min(1, t / 0.6);
				tip.setFromAxisAngle(axis, -1.5 * fall * fall);
				group.quaternion.copy(upright).multiply(tip);
				group.position.y = -0.4 * Math.max(0, (t - 0.6) / 0.4);
			},
			() => scene.remove(group),
		);
	}
}
