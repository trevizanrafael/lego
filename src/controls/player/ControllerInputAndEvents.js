import * as THREE from 'three';
import {
  isFactionOperatorKey,
  getFactionPairOperators
} from '../../entities/operators/OperatorCatalog.js';

export const controllerInputAndEventsMethods = {
  _bindEvents() {
    window.addEventListener('keydown', (e) => this._onKey(e, true));
    window.addEventListener('keyup', (e) => this._onKey(e, false));
    this.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

    this.domElement.addEventListener('mousedown', (e) => this._handlePointerButtonDown(e.button, { fromGamepad: false }));
    window.addEventListener('mouseup', (e) => this._handlePointerButtonUp(e.button));

    window.addEventListener('blur', () => this.resetHeldInputs());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.resetHeldInputs();
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.domElement;
      if (!this.isPointerLocked) this.resetHeldInputs();
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const recentPauseToggle =
        this.hud?._lastPauseToggleTime !== undefined &&
        nowMs - this.hud._lastPauseToggleTime < 250;
      if (this.isPointerLocked) {
        this._skipNextLockedMouseMove = true;
        this.hasEnteredGame = true;
      } else if (
        !recentPauseToggle &&
        this.hasEnteredGame && !this.hud?.isTitleScreenActive &&
        !this.hud?.isPauseMenuOpen && !this.hud?.isFullMapOpen &&
        !this.hud?.isDossierOpen && !this.hud?.isHeroWheelOpen &&
        !this.hud?.isCharacterGridOpen &&
        !this.hud?.isCreatorOpen && !this.hud?.isCustomsOpen &&
        !this.hud?.isAircraftStudioOpen && !this.hud?.isTikTokRadioOpen &&
        !this.fastTravelState?.active
      ) {
        this.hud?.setPauseMenuOpen(true, this);
      }
      const promptEl = document.getElementById('pointer-prompt');
      if (promptEl) {
        const shouldShowPrompt =
          !this.isPointerLocked && !this.hasEnteredGame &&
          !this.hud?.isTitleScreenActive && !this.hud?.isPauseMenuOpen &&
          !this.hud?.isFullMapOpen && !this.hud?.isDossierOpen &&
          !this.hud?.isHeroWheelOpen && !this.hud?.isCharacterGridOpen &&
          !this.hud?.isCreatorOpen &&
          !this.hud?.isCustomsOpen && !this.hud?.isAircraftStudioOpen &&
          !this.hud?.isTikTokRadioOpen;
        promptEl.classList.toggle('visible', shouldShowPrompt);
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (
        this.hud?.isTitleScreenActive || this.hud?.isPauseMenuOpen ||
        this.hud?.isFullMapOpen || this.hud?.isDossierOpen ||
        this.hud?.isCharacterGridOpen ||
        this.hud?.isCreatorOpen || this.hud?.isCustomsOpen ||
        this.hud?.isAircraftStudioOpen || this.fastTravelState?.active
      ) {
        return;
      }
      if (this.hud?.isRadioWheelOpen) {
        this.hud.updateRadioWheelAim(e.movementX || 0, e.movementY || 0);
        return;
      }
      if (this.hud?.isHeroWheelOpen) {
        if (Math.hypot(e.movementX, e.movementY) > 10) {
          this.hud.setHeroWheelDirection(e.movementX, e.movementY);
        }
        return;
      }
      if (!this.isPointerLocked && !this.isDraggingMouse) return;
      if (!this._acceptMouseLook(e.movementX, e.movementY)) return;
      const sensMult = THREE.MathUtils.clamp(Number(this.hud?.settings?.mouseSensitivity ?? 1.0), 0.2, 2.5);
      const aimSensScale = this.operatorWeapons?.getAimSensitivityScale?.() ?? 1.0;
      const sensitivity = 0.0032 * sensMult * aimSensScale;
      const invertSign = this.hud?.settings?.invertY ? -1 : 1;
      this.yaw -= e.movementX * sensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * sensitivity * invertSign, -1.48, 1.48);
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (
          this.hud?.isFullMapOpen || this.hud?.isCharacterGridOpen ||
          this.hud?.isCreatorOpen ||
          this.hud?.isCustomsOpen || this.hud?.isAircraftStudioOpen ||
          this.fastTravelState?.active
        ) {
          return;
        }
        if (this.hud?.isRadioWheelOpen) {
          this.hud.stepRadioWheelSelection(e.deltaY > 0 ? 1 : -1);
          return;
        }
        if (e.target && typeof e.target.closest === 'function' && e.target.closest('#fullmap-modal')) {
          return;
        }
        if (this.operatorWeapons?.isScopedIn && typeof this.operatorWeapons.handleScopeWheel === 'function') {
          this.operatorWeapons.handleScopeWheel(e.deltaY);
          return;
        }
        if (
          this.minifigure?.currentHeroKey === 'vingador' &&
          !this.currentVehicle && !this.hud?.isDossierOpen && !this.hud?.isHeroWheelOpen
        ) {
          this._cycleVingadorWeapon(e.deltaY > 0 ? 1 : -1);
          return;
        }
        this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + e.deltaY * 0.005, 3.2, 12.0);
      },
      { passive: true }
    );
  },

  /** Clique do mouse ou gatilho do controle (RT = 0, LT = 2). */
  _handlePointerButtonDown(button, { fromGamepad = false } = {}) {
    if (
      this.hud?.isTitleScreenActive || this.hud?.isPauseMenuOpen ||
      this.hud?.isCreatorOpen || this.hud?.isCustomsOpen ||
      this.hud?.isAircraftStudioOpen || this.hud?.isTikTokRadioOpen ||
      this.hud?.isCharacterGridOpen || this.hud?.isHeroWheelOpen
    ) {
      return;
    }
    const wasEnteredGame = Boolean(this.hasEnteredGame);
    this.hasEnteredGame = true;
    const promptEl = document.getElementById('pointer-prompt');
    const promptWasVisible = Boolean(promptEl?.classList?.contains?.('visible'));
    if (promptEl) promptEl.classList.remove('visible');

    if (!fromGamepad && !document.pointerLockElement && this.domElement.requestPointerLock) {
      this.relockPointer();
      if (!wasEnteredGame && promptWasVisible && button === 0) {
        this.isDraggingMouse = true;
        return;
      }
    }

    if (button === 0) {
      if (!fromGamepad) this.isDraggingMouse = true;
      this.mouseButtons.left = true;
      this.minifigure?.stopEmote?.();
      if (this.activeRide) return;
      if (this.currentVehicle) {
        this._fireVehicleWeapon();
      } else if (this.operatorWeapons?.isOperatorActive()) {
        this.operatorWeapons.handlePrimaryMouseDown();
      } else {
        this._firePrimaryAction();
      }
    } else if (button === 2) {
      this.mouseButtons.right = true;
      this.minifigure?.stopEmote?.();
      if (this.activeRide) return;
      const hero = this.minifigure.currentHeroKey;
      if (isFactionOperatorKey(hero)) {
        this.operatorWeapons?.syncScopeState?.();
        return;
      }
      if (this.currentVehicle) {
        if (hero === 'turbo') this._summonAndMountTurboGhostBike();
      } else if (hero === 'caveira') {
        this._throwCaveiraGrenade();
      } else if (hero === 'tita') {
        this._toggleTitaCarGrabOrThrow();
      } else if (hero === 'vingador') {
        this._cycleVingadorWeapon();
      } else if (hero === 'sombra') {
        this._triggerSombraGrapple();
      } else if (hero === 'turbo') {
        this._summonAndMountTurboGhostBike();
      } else if (hero === 'voltaico') {
        this._triggerVoltaicoLightningBlink();
      } else if (hero === 'vortex') {
        this._triggerVortexAbyssalLasso();
      } else if (hero === 'op09') {
        this.customHeroPowers?.triggerMobilityKey();
      }
    }
  },

  _handlePointerButtonUp(button) {
    if (button === 0) {
      this.isDraggingMouse = false;
      this.mouseButtons.left = false;
      this.operatorWeapons?.handlePrimaryMouseUp?.();
    } else if (button === 2) {
      this.mouseButtons.right = false;
      this.operatorWeapons?.syncScopeState?.();
    }
  },

  resetHeldInputs() {
    this.keys.forward = false;
    this.keys.backward = false;
    this.keys.left = false;
    this.keys.right = false;
    this.keys.sprint = false;
    this.keys.turbo = false;
    this.keys.jump = false;
    this.keys.descend = false;
    this.mouseButtons.left = false;
    this.mouseButtons.right = false;
    this.isDraggingMouse = false;
    this.isDrifting = false;
    this.isTurboActive = false;
    this.turboOverdriveActive = false;
    this.operatorWeapons?.resetHeldState?.();
    if (this.titaJumpCharging) {
      this.titaJumpCharging = false;
      this.titaJumpChargeTime = 0;
    }
    if (this.supernovaCharging) {
      this.supernovaCharging = false;
      this.supernovaChargeTime = 0;
      this.destructibles?.updateSupernovaChargeVisual?.(false, this.position);
    }
    if (this.minifigure) {
      this.minifigure.isBeaming = false;
      this.minifigure.titaJumpChargeRatio = 0;
    }
    this.destructibles?.updateSolarBeam?.(false);
  },

  /**
   * Navegadores mandam um salto falso de mouse logo após travar o cursor (e às vezes ao voltar o foco).
   * Sem este filtro a câmera nascia olhando para o céu.
   */
  _acceptMouseLook(movementX, movementY) {
    if (this._skipNextLockedMouseMove) {
      this._skipNextLockedMouseMove = false;
      if (Math.hypot(movementX || 0, movementY || 0) > 24) return false;
    }
    return true;
  },

  relockPointer() {
    this.hasEnteredGame = true;
    const promptEl = document.getElementById('pointer-prompt');
    if (promptEl) promptEl.classList.remove('visible');
    if (!document.pointerLockElement && this.domElement?.requestPointerLock) {
      try {
        const res = this.domElement.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) {
        // Ignora erro caso chamado em ambiente de teste sem gesto de usuário
      }
    }
  },

  _onKey(e, isDown) {
    // Sempre processa soltura de teclas (!isDown) ANTES de qualquer return de modal/menu!
    if (!isDown) {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.keys.forward = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.keys.backward = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.keys.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.keys.right = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.keys.sprint = false;
          break;
        case 'ControlLeft':
        case 'ControlRight':
        case 'KeyC':
          this.keys.descend = false;
          break;
        case 'Space':
          this.keys.jump = false;
          break;
        case 'KeyQ':
          this.keys.turbo = false;
          if (this.minifigure?.currentHeroKey === 'turbo') {
            this._triggerTurboOverdrive(false);
          }
          break;
        case 'KeyZ':
        case 'KeyP':
          if (this.hud?.isRadioWheelOpen) {
            this.hud.setRadioWheelOpen(false, this);
          }
          break;
      }
    }

    const targetTag = e.target?.tagName;
    const isTypingInInput =
      (targetTag === 'INPUT' && e.target?.type !== 'range') ||
      targetTag === 'TEXTAREA' ||
      Boolean(e.target?.isContentEditable);

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const pauseToggleReady =
      this.hud?._lastPauseToggleTime === undefined ||
      nowMs - this.hud._lastPauseToggleTime >= 120;

    if (this.hud?.isCreatorOpen) {
      if (e.code === 'Escape' && isDown && !e.repeat) {
        this.hud._lastPauseToggleTime = nowMs;
        this.hud.creatorStudio?.close(false);
      }
      return;
    }
    if (this.hud?.isCustomsOpen) {
      if (e.code === 'Escape' && isDown && !e.repeat) {
        this.hud._lastPauseToggleTime = nowMs;
        this.hud.customsStudio?.close(false);
      }
      return;
    }
    if (this.hud?.isAircraftStudioOpen) {
      if (e.code === 'Escape' && isDown && !e.repeat) {
        this.hud._lastPauseToggleTime = nowMs;
        this.hud.aircraftStudio?.close(true);
      }
      return;
    }

    if (this.hud?.isRadioWheelOpen && e.code === 'Escape' && isDown && !e.repeat) {
      this.hud._lastPauseToggleTime = nowMs;
      this.hud.setRadioWheelOpen(false, this);
      return;
    }

    if (isTypingInInput) return;

    if (this.hud?.isConfirmDialogOpen) {
      return;
    }
    if (this.hud?.isTitleScreenActive) {
      if (!this.hud._menuNavBound && e.code === 'Escape' && isDown && !e.repeat && this.hud?.isPauseMenuOpen && pauseToggleReady) {
        this.hud.setPauseMenuOpen(false, this);
      }
      return;
    }
    if (this.hud?.isPauseMenuOpen) {
      if (!this.hud._menuNavBound && e.code === 'Escape' && isDown && !e.repeat && pauseToggleReady) {
        this.hud.setPauseMenuOpen(false, this);
      }
      return;
    }

    if (this.hud?.isCharacterGridOpen || this.hud?.isHeroWheelOpen) {
      const closeGrid = (confirm = false) => {
        if (typeof this.hud.setCharacterGridOpen === 'function') this.hud.setCharacterGridOpen(false, this, confirm);
        else this.hud.setHeroWheelOpen?.(false, this, confirm);
      };
      const stepGrid = (dx, dy) => {
        if (typeof this.hud.stepCharacterGridSelection === 'function') this.hud.stepCharacterGridSelection(dx, dy);
        else this.hud.stepHeroWheelSelection?.(dx || dy);
      };
      if (e.code === 'Tab') {
        e.preventDefault?.();
        if (isDown && !e.repeat) closeGrid(false);
        return;
      }
      if (!isDown || e.repeat) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault?.(); return void stepGrid(-1, 0); }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault?.(); return void stepGrid(1, 0); }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault?.(); return void stepGrid(0, -1); }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault?.(); return void stepGrid(0, 1); }
      if (e.code === 'Digit1' || e.code === 'Digit2') {
        e.preventDefault?.();
        const slotIdx = e.code === 'Digit1' ? 0 : 1;
        const pairKey = this.hud._gridNavMatrix?.[0]?.[slotIdx];
        if (pairKey && typeof this.hud.confirmCharacterGridSelection === 'function') {
          this.hud.confirmCharacterGridSelection(pairKey);
        } else {
          const activeFaction = this.hud?.playerFaction || this.world?.livingCity?.playerFaction || 'cv';
          const pair = getFactionPairOperators(activeFaction);
          if (pair?.[slotIdx]) this.switchToHero(pair[slotIdx].key);
          closeGrid(false);
        }
        return;
      }
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
        e.preventDefault?.();
        if (typeof this.hud.confirmCharacterGridSelection === 'function') this.hud.confirmCharacterGridSelection();
        else closeGrid(true);
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault?.();
        this.hud._lastPauseToggleTime = nowMs;
        closeGrid(false);
      }
      return;
    }

    switch (e.code) {
      case 'Escape':
        if (isDown && !e.repeat) {
          if (this.hud?.isCharacterGridOpen && typeof this.hud.setCharacterGridOpen === 'function') {
            this.hud._lastPauseToggleTime = nowMs;
            this.hud.setCharacterGridOpen(false, this);
          } else if (this.hud?.isDossierOpen) {
            this.hud._lastPauseToggleTime = nowMs;
            this.hud.setHeroDossierOpen(false, this);
          } else if (this.hud?.isFullMapOpen) {
            this.hud._lastPauseToggleTime = nowMs;
            this.hud.setFullMapOpen(false, this.world, this);
          } else if (this.hud?.isHeroWheelOpen) {
            this.hud._lastPauseToggleTime = nowMs;
            this.hud.setHeroWheelOpen(false, this, false);
          } else if (this.hud && pauseToggleReady) {
            this.hud.setPauseMenuOpen(!this.hud.isPauseMenuOpen, this);
          }
        }
        break;
      case 'KeyW':
      case 'ArrowUp':
        this.keys.forward = isDown;
        if (isDown) this.minifigure?.stopEmote?.();
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.keys.backward = isDown;
        if (isDown) this.minifigure?.stopEmote?.();
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.keys.left = isDown;
        if (isDown) this.minifigure?.stopEmote?.();
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.keys.right = isDown;
        if (isDown) this.minifigure?.stopEmote?.();
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.keys.sprint = isDown;
        if (isDown && this.currentVehicle) {
          this.keys.turbo = false;
          this.isTurboActive = false;
        }
        break;
      case 'ControlLeft':
      case 'ControlRight':
      case 'KeyC': {
        const hero = this.minifigure?.currentHeroKey;
        const canCtrlRollHero = isFactionOperatorKey(hero) || hero === 'caveira' || hero === 'sombra';
        if (canCtrlRollHero && !this.currentVehicle && !this.activeRide && !this.isFlying) {
          this.keys.descend = false;
          if (isDown && !e.repeat) {
            this._triggerCtrlTacticalRoll?.();
            this.operatorWeapons?.syncScopeState?.();
          }
        } else {
          this.keys.descend = isDown;
        }
        break;
      }
      case 'Tab':
        e.preventDefault?.();
        if (isDown && !e.repeat) {
          if (this.hud) {
            if (typeof this.hud.toggleCharacterGrid === 'function') {
              this.hud.toggleCharacterGrid(this);
            } else if (typeof this.hud.setCharacterGridOpen === 'function') {
              this.hud.setCharacterGridOpen(!this.hud.isCharacterGridOpen, this, false);
            } else {
              this.hud.setHeroWheelOpen(!this.hud.isHeroWheelOpen, this, false);
            }
          } else {
            this.toggleHero();
          }
        }
        break;
      case 'KeyF':
        if (isDown && !e.repeat) {
          this.toggleVehicleInteraction();
          this.operatorWeapons?.syncScopeState?.();
        }
        break;
      case 'KeyK':
        if (isDown && !e.repeat) {
          if (
            this.position.y > 404 &&
            this.world?.helicarrierHangarData &&
            this.hud?.aircraftStudio &&
            !this.hud.isAircraftStudioOpen
          ) {
            const nearbyAir = this.currentVehicle || this.findNearbyVehicle?.();
            const initialType = nearbyAir?.mesh?.userData?.carType || null;
            this.hud.aircraftStudio.open(this.world, this, initialType);
          } else {
            this.hud?.tiktokRadio?.togglePower?.(true);
          }
        }
        break;
      case 'KeyB':
        if (
          isDown && !e.repeat && !this.currentVehicle &&
          !this.activeRide && this.isGrounded && !this.isFlying
        ) {
          this.velocity.set(0, 0, 0);
          this.currentSpeed = 0;
          this.minifigure?.triggerNextEmote?.();
        }
        break;
      case 'KeyX':
        if (isDown && !e.repeat && this.currentVehicle) this._triggerVehicleHydraulicJump();
        break;
      case 'KeyH':
        if (isDown && !e.repeat && this.hud) this.hud.toggleHeroDossier(this);
        break;
      case 'KeyM':
        if (isDown && !e.repeat && this.onToggleFullMap) this.onToggleFullMap();
        break;
      case 'F8':
        if (isDown && !e.repeat) {
          e.preventDefault?.();
          this.onToggleCollisionDebug?.();
        }
        break;
      case 'KeyZ':
      case 'KeyP':
        if (isDown && !e.repeat && this.hud) {
          this.hud.setRadioWheelOpen(true, this);
        }
        break;
      case 'BracketRight':
        if (isDown && !e.repeat && this.hud) this.hud.stepRadioWheelSelection(1);
        break;
      case 'BracketLeft':
        if (isDown && !e.repeat && this.hud) this.hud.stepRadioWheelSelection(-1);
        break;
      default:
        this._handleHeroAndCombatKeyShortcuts(e, isDown);
        break;
    }
  }
};
