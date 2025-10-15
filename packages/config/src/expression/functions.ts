export const sum = (...args: number[]): number => args.reduce((acc, val) => acc + val, 0);
export const round = (num: number, decimals: number = 0): number => {
    const factor = Math.pow(10, decimals);
    return Math.round(num * factor) / factor;
};
export const if_ = (condition: any, thenBranch: any, elseBranch: any): any => {
    return condition ? thenBranch : elseBranch;
}
export const clamp = (value: number, min: number, max: number): number => {
    return Math.max(min, Math.min(max, value));
}
