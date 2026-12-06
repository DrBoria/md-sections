import styled from "styled-components";

/**
 * The band of panels under the counters: as many equal columns as fit and one on
 * a narrow screen. The gaps and the rhythm around the band are the zone's; the
 * panels themselves are `Panel`s, so this file arranges and never paints.
 */
export const Grid = styled.div`
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(calc(${({ theme }) => theme.offsets.section} * 20), 1fr));
	gap: ${({ theme }) => theme.offsets.betweenElements};
`;

/**
 * The paragraph under a panel's rows: it starts one rhythm below the last row,
 * the same distance the rows keep from each other, so it reads as the panel's
 * conclusion rather than as one more row.
 */
export const NoteBlock = styled.div`
	margin-top: ${({ theme }) => theme.offsets.betweenElements};
`;

