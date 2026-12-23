import { memo, useCallback, useEffect, useRef, useState, type AnimationEvent } from 'react';
import diplomaCutoutUrl from '../../assets/collage/diploma-cutout.webp';
import doctorWb1Url from '../../assets/collage/doctor-wb-1.webp';
import doctorWb2Url from '../../assets/collage/doctor-wb-2.webp';
import doctorWb3Url from '../../assets/collage/doctor-wb-3.webp';
import handGripSideUrl from '../../assets/collage/hand-grip-side.webp';
import strainerSideBackUrl from '../../assets/collage/strainer-side-back.webp';
import strainerSideFrontUrl from '../../assets/collage/strainer-side-front.webp';
import studentWb1Url from '../../assets/collage/student-wb-1.webp';
import studentWb2Url from '../../assets/collage/student-wb-2.webp';
import studentWb3Url from '../../assets/collage/student-wb-3.webp';
import studentWb4Url from '../../assets/collage/student-wb-4.webp';
import studentWb5Url from '../../assets/collage/student-wb-5.webp';
import studentWb6Url from '../../assets/collage/student-wb-6.webp';
import { CollagePhoto } from './CollagePhoto.tsx';

interface DropSlot {
  left: string;
  top?: string;
}

interface CycleLayout {
  dropins: [DropSlot, DropSlot, DropSlot, DropSlot, DropSlot];
  fallouts: [DropSlot, DropSlot, DropSlot, DropSlot];
}

function shuffle<T>(items: T[]): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function randomInRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function bowlExitTop(leftPct: number): string {
  // Follow the parabolic curve of the strainer bowl (center ~27%, edges ~11%/43%)
  const edgeOffset = Math.min(1, Math.pow((leftPct - 27) / 16, 2));
  const topPct = 24 - edgeOffset * 10.5 + randomInRange(-1.5, 1.5);
  return `${topPct.toFixed(1)}%`;
}

function createRandomCycleLayout(): CycleLayout {
  const dropZones = shuffle([
    [12, 17],
    [18, 23],
    [24, 29],
    [30, 36],
    [37, 43],
  ] as const);

  const fallZones = shuffle([
    [11, 16.5],
    [18.5, 24.5],
    [26.5, 32.5],
    [34.5, 40.5],
  ] as const);

  const makeDrop = ([min, max]: readonly [number, number]): DropSlot => ({
    left: `${randomInRange(min, max).toFixed(1)}%`,
  });

  const makeFall = ([min, max]: readonly [number, number]): DropSlot => {
    const x = randomInRange(min, max);
    return {
      left: `${x.toFixed(1)}%`,
      top: bowlExitTop(x),
    };
  };

  return {
    dropins: [
      makeDrop(dropZones[0]),
      makeDrop(dropZones[1]),
      makeDrop(dropZones[2]),
      makeDrop(dropZones[3]),
      makeDrop(dropZones[4]),
    ],
    fallouts: [
      makeFall(fallZones[0]),
      makeFall(fallZones[1]),
      makeFall(fallZones[2]),
      makeFall(fallZones[3]),
    ],
  };
}

export const SieveStudentsCollage = memo(function SieveStudentsCollage() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [isPaused, setIsPaused] = useState(
    () => typeof IntersectionObserver !== 'undefined',
  );
  const [cycleLayout, setCycleLayout] = useState<CycleLayout>(createRandomCycleLayout);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsPaused(!entry.isIntersecting);
      },
      { rootMargin: '120px 0px' },
    );
    observer.observe(stage);

    return () => {
      observer.disconnect();
    };
  }, []);

  const handleCycleIteration = useCallback((event: AnimationEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.animationName !== 'home-sieve-toss') {
      return;
    }
    setCycleLayout(createRandomCycleLayout());
  }, []);

  return (
    <div
      ref={stageRef}
      className={`home-sieve-stage ${isPaused ? 'home-sieve-stage-paused' : ''}`.trim()}
      aria-hidden="true"
    >
      {/* Act 1: 5 tiny whole-body students fall fast and hard from high above, then wait */}
      <div className="home-sieve-inflow">
        <CollagePhoto
          targetId="sievePeople"
          src={studentWb6Url}
          alt=""
          className="home-sieve-dropin home-sieve-dropin-1"
          style={cycleLayout.dropins[0]}
          draggable={false}
        />
        <CollagePhoto
          targetId="sievePeople"
          src={studentWb3Url}
          alt=""
          className="home-sieve-dropin home-sieve-dropin-2"
          style={cycleLayout.dropins[1]}
          draggable={false}
        />
        <CollagePhoto
          targetId="sievePeople"
          src={studentWb1Url}
          alt=""
          className="home-sieve-dropin home-sieve-dropin-3"
          style={cycleLayout.dropins[2]}
          draggable={false}
        />
        <CollagePhoto
          targetId="sievePeople"
          src={studentWb4Url}
          alt=""
          className="home-sieve-dropin home-sieve-dropin-4"
          style={cycleLayout.dropins[3]}
          draggable={false}
        />
        <CollagePhoto
          targetId="sievePeople"
          src={studentWb2Url}
          alt=""
          className="home-sieve-dropin home-sieve-dropin-5"
          style={cycleLayout.dropins[4]}
          draggable={false}
        />
      </div>

      {/* Act 2: 3 smaller joyful doctors + diploma fall out from randomized places across the bowl */}
      <div className="home-sieve-fall-zone">
        <CollagePhoto
          targetId="sievePeople"
          src={doctorWb1Url}
          alt=""
          className="home-sieve-doctor home-sieve-doctor-1"
          style={cycleLayout.fallouts[0]}
          draggable={false}
        />
        <CollagePhoto
          targetId="sievePeople"
          src={doctorWb2Url}
          alt=""
          className="home-sieve-doctor home-sieve-doctor-2"
          style={cycleLayout.fallouts[1]}
          draggable={false}
        />
        <CollagePhoto
          targetId="sievePeople"
          src={diplomaCutoutUrl}
          alt=""
          className="home-sieve-doctor home-sieve-prop-diploma"
          style={cycleLayout.fallouts[2]}
          draggable={false}
        />
        <CollagePhoto
          targetId="sievePeople"
          src={doctorWb3Url}
          alt=""
          className="home-sieve-doctor home-sieve-doctor-3"
          style={cycleLayout.fallouts[3]}
          draggable={false}
        />
      </div>

      {/* Strainer overflowing with 24 tiny stacked whole-body students + hand from right edge */}
      <div className="home-sieve-assembly" onAnimationIteration={handleCycleIteration}>
        <CollagePhoto
          targetId="sieveStrainer"
          src={strainerSideBackUrl}
          alt=""
          className="home-sieve-base"
          draggable={false}
        />

        <div className="home-sieve-students">
          <div className="home-sieve-students-back">
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb1Url}
              alt=""
              className="home-sieve-student home-sieve-stack-1"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb4Url}
              alt=""
              className="home-sieve-student home-sieve-stack-2"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb3Url}
              alt=""
              className="home-sieve-student home-sieve-stack-3"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb2Url}
              alt=""
              className="home-sieve-student home-sieve-stack-4"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb6Url}
              alt=""
              className="home-sieve-student home-sieve-stack-5"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb5Url}
              alt=""
              className="home-sieve-student home-sieve-stack-6"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb5Url}
              alt=""
              className="home-sieve-student home-sieve-stack-7"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb6Url}
              alt=""
              className="home-sieve-student home-sieve-stack-8"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb2Url}
              alt=""
              className="home-sieve-student home-sieve-stack-9"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb3Url}
              alt=""
              className="home-sieve-student home-sieve-stack-10"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb1Url}
              alt=""
              className="home-sieve-student home-sieve-stack-11"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb4Url}
              alt=""
              className="home-sieve-student home-sieve-stack-12"
              draggable={false}
            />
          </div>

          <div className="home-sieve-students-front">
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb1Url}
              alt=""
              className="home-sieve-student home-sieve-stack-13"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb4Url}
              alt=""
              className="home-sieve-student home-sieve-stack-14"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb3Url}
              alt=""
              className="home-sieve-student home-sieve-stack-15"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb2Url}
              alt=""
              className="home-sieve-student home-sieve-stack-16"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb6Url}
              alt=""
              className="home-sieve-student home-sieve-stack-17"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb5Url}
              alt=""
              className="home-sieve-student home-sieve-stack-18"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb6Url}
              alt=""
              className="home-sieve-student home-sieve-stack-19"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb1Url}
              alt=""
              className="home-sieve-student home-sieve-stack-20"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb2Url}
              alt=""
              className="home-sieve-student home-sieve-stack-21"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb3Url}
              alt=""
              className="home-sieve-student home-sieve-stack-22"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb4Url}
              alt=""
              className="home-sieve-student home-sieve-stack-23"
              draggable={false}
            />
            <CollagePhoto
              targetId="sievePeople"
              src={studentWb5Url}
              alt=""
              className="home-sieve-student home-sieve-stack-24"
              draggable={false}
            />
          </div>
        </div>

        <CollagePhoto
          targetId="sieveStrainer"
          skipOutline
          src={strainerSideFrontUrl}
          alt=""
          className="home-sieve-front-rim"
          draggable={false}
        />
        <CollagePhoto
          targetId="sieveHand"
          src={handGripSideUrl}
          alt=""
          className="home-sieve-hand"
          draggable={false}
        />
      </div>
    </div>
  );
});
