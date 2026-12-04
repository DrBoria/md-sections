import styled from "styled-components";

/**
 * The box of one finding row in the table's grid. It is `display: contents`, so
 * the six cells stay the grid's own items and the columns do not move; the box
 * exists so a row can be named and read as one node. The two rules the grid
 * would draw on its direct children (a rule under the row, the overlay on hover)
 * are drawn here, because the cells are no longer the grid's direct children.
 */
export const RowGroup = styled.div`
	display: contents;

	& > div {
		border-bottom: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
		transition: background ${({ theme }) => theme.animation.speed.normal}
			${({ theme }) => theme.animation.easing.standard};
	}

	& > div:hover {
		background-color: ${({ theme }) => theme.colors.overlay};
	}
`;
