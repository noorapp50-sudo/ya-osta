// On-foot movement with Rapier's kinematic character controller.
import RAPIER from '@dimforge/rapier3d-compat';

export class HeroController {
  readonly body: RAPIER.RigidBody;
  private controller: RAPIER.KinematicCharacterController;
  private verticalVelocity = 0;
  private grounded = false;
  readonly radius = 0.3;
  readonly halfHeight = 0.55;

  constructor(world: RAPIER.World, position: { x: number; y: number; z: number }) {
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(position.x, position.y, position.z),
    );
    world.createCollider(RAPIER.ColliderDesc.capsule(this.halfHeight, this.radius).setFriction(0.4), this.body);
    this.controller = world.createCharacterController(0.02);
    this.controller.enableAutostep(0.35, 0.2, true);
    this.controller.enableSnapToGround(0.35);
    this.controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((38 * Math.PI) / 180);
    this.controller.setApplyImpulsesToDynamicBodies(true);
  }

  get isGrounded(): boolean {
    return this.grounded;
  }

  get position(): { x: number; y: number; z: number } {
    const t = this.body.translation();
    return { x: t.x, y: t.y, z: t.z };
  }

  teleport(x: number, y: number, z: number): void {
    this.body.setNextKinematicTranslation({ x, y, z });
    this.body.setTranslation({ x, y, z }, true);
    this.verticalVelocity = 0;
  }

  update(dt: number, forward: number, strafe: number, sprint: boolean): void {
    const speed = sprint ? 5.4 : 3.0;
    const desired = { x: strafe * speed * dt, y: 0, z: forward * speed * dt };

    this.verticalVelocity -= 22 * dt;
    if (this.grounded && this.verticalVelocity < 0) this.verticalVelocity = -1;
    desired.y = this.verticalVelocity * dt;

    this.controller.computeColliderMovement(this.body.collider(0), desired);
    const movement = this.controller.computedMovement();
    const t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + movement.x, y: t.y + movement.y, z: t.z + movement.z });
    this.grounded = this.controller.computedGrounded();
    if (this.grounded && this.verticalVelocity < 0) this.verticalVelocity = 0;
  }
}
