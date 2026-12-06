import styled from "styled-components";

/**
 * The verdict lines: one row per term, the name on the left and the number on
 * the right. The gaps are the zone's own rhythm, so the panel never states a
 * distance the theme has not heard of.
 */
export const Lines = styled.div`
	display: grid;
	row-gap: ${({ theme }) => theme.offsets.elementContent};
	margin-top: ${({ theme }) => theme.offsets.betweenElements};
`;

/**
 * The pair's terms: as many equal cells as fit, one on a narrow panel. The
 * minimum width is a multiple of the section offset, never a typed pixel size.
 */
export const Terms = styled.div`
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(calc(${({ theme }) => theme.offsets.section} * 6), 1fr));
	gap: ${({ theme }) => theme.offsets.elementContent};
	margin-top: ${({ theme }) => theme.offsets.elementContent};
`;

/** One term: its symbol above, its value below. */
export const Term = styled.div`
	display: flex;
	flex-direction: column;
	gap: ${({ theme }) => theme.offsets.elementContent};
	min-width: 0;
`;
