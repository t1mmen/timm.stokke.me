/** Half the angle the picture is high. A phone held upright would see a slit, so it sees more. */
export const halfAngle = (aspect: number) => (aspect < 1 ? 0.78 : 0.6);
