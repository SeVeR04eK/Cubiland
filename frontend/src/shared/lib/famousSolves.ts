import { t } from '@lingui/core/macro';

/** A solve that was a world record on its day, with the official scramble. */
export interface FamousSolve {
  solver: string;
  /** In seconds, as the World Cube Association writes it. */
  time: string;
  competition: string;
  scramble: string;
}

/**
 * The newest first. Before one is added, its scramble has to be proved in the test,
 * where the moves of its solution must lead to a solved cube.
 */
export const FAMOUS_SOLVES: readonly [FamousSolve, ...FamousSolve[]] = [
  {
    solver: 'Xuanyi Geng',
    time: '2.51',
    competition: 'Guangzhou Grand Open 2026',
    scramble: "B2 D2 B2 D R2 U' F2 D' U' B' D2 B2 U2 R2 D F D' F2 R",
  },
  {
    solver: 'Teodor Zajder',
    time: '2.76',
    competition: 'GLS Big Cubes Gdańsk 2026',
    scramble: "L B R2 B' R2 U2 F D R2 U R2 F2 D2 R U B L2",
  },
  {
    solver: 'Xuanyi Geng',
    time: '3.05',
    competition: 'Shenyang Spring 2025',
    scramble: "R2 D2 R2 D2 U' F2 D L2 B2 R' D R B2 U2 L R2 D U2 F R2",
  },
  {
    solver: 'Max Park',
    time: '3.13',
    competition: 'Pride in Long Beach 2023',
    scramble: "D U F2 L2 U' B2 F2 D L2 U R' F' D R' F' U L D' F' D R2",
  },
  {
    solver: 'Yusheng Du',
    time: '3.47',
    competition: 'Wuhu Open 2018',
    scramble: "F U2 L2 B2 F' U L2 U R2 D2 L' B L2 B' R2 U2",
  },
  {
    solver: 'Feliks Zemdegs',
    time: '4.22',
    competition: 'Cube for Cambodia 2018',
    scramble: "L U2 D R' F2 R2 L2 U R' F' D2 F2 D2 B U L2 B2",
  },
  {
    solver: 'SeungBeom Cho',
    time: '4.59',
    competition: 'ChicaGhosts 2017',
    scramble: "U2 L' D2 L D2 R F2 D2 R' D2 U2 B U L U L' R D L2 F2 U2 R'",
  },
  {
    solver: 'Feliks Zemdegs',
    time: '4.73',
    competition: 'POPS Open 2016',
    scramble: "U2 F L2 U2 R2 F L2 F2 L' D' B2 R D2 R' B' U' L' B'",
  },
  {
    solver: 'Mats Valk',
    time: '4.74',
    competition: 'Jawa Timur Open 2016',
    scramble: "F2 U2 R2 F' L2 F2 U' R F D U F2 U R B R2 U B' R'",
  },
  {
    solver: 'Lucas Etter',
    time: '4.90',
    competition: 'River Hill Fall 2015',
    scramble: "R2 B D2 F2 U2 R D2 L' B L' B D R' F' U B2 F L",
  },
];

/** What there is to say about it, beside its scramble. */
export const aboutFamousSolve = ({ solver, time, competition }: FamousSolve): string =>
  t`${solver} set a world record with it: ${time} seconds at ${competition}.`;
