import { Empty } from "@md-code/components/empty";
import { SubtleText } from "@md-code/components/subtle-text";
import { entityId } from "@md-code/sections/default/report/model/entity";
import { switchableMembersOf } from "@md-code/sections/default/report/model/kinds";
import { Panel } from "@md-code/sections/default/report/Panel/index";
import { Chip } from "@md-code/components/chip";
import { fixed, location } from "@md-code/utils/format";
import { ellipsisPath } from "@md-code/utils/text";
import React from "react";

import { PairPane } from "./index";
import { Body, Loc, Locs, MemberMeta, MemberTab, Stand, Switcher, SwitcherLabel } from "./styles";
import { Nav } from "./nav";
import type { PairPanelProps } from "./types";

// ── THE OPEN PAIR, IN FULL ──────────────────────────────────────────────────
//
// What the right pane of the pair screen holds once a finding is chosen: what
// the run decided about it, where the two sides are, the cluster it belongs to,
// and then the board — or, for a finding the board cannot draw, the function body
// or the reason it was set aside. Below it, the members a cluster absorbed.
//
// Every branch is a branch of the PAYLOAD, not a choice of this file: a finding
// either has a pair, a body, or a sentence explaining its silence.

/**
 * The pair the route opened: its verdict, its two places, the cluster switches,
 * the board and the members. It draws; the screen owns which finding that is.
 */
export const PairPanel = ({
	finding,
	pair,
	modes,
	hrefOf,
	statusOf,
	prev,
	next,
	groupHref,
	note,
	snapshotDeps,
	tokenize,
	engine,
	cliNote,
	defaultMode,
	signatureNote,
	localLabel = "Local",
	canonicalLabel = "Canonical",
	membersLabel,
	selectedMember,
	onMemberSelect,
}: PairPanelProps) => {
	if (!finding) {
		return (
			<Panel>
				<Empty>No findings with a diff.</Empty>
			</Panel>
		);
	}

	const members = finding.members ?? [];
	// A group row carries its members as addressable pairs; older cluster rows carry
	// one switch per absorbed item. Either list draws the same switcher.
	const switchable = switchableMembersOf(finding);
	const clusterMembers = finding.clusterMembers ?? [];
	const switches: readonly { readonly id: string; readonly name?: string; readonly path?: string; readonly line?: number; readonly score?: number }[] =
		switchable.length > 0 ? switchable : clusterMembers;
	const activeId = selectedMember ?? finding.id;
	const onSelect = onMemberSelect;
	const headline = finding.right?.name ?? (members.length > 0 ? `↔ ${members.length} members` : "—");
	const weakest = finding.clusterScore;

	return (
		<>
			<Panel
				data-testid="pair-panel"
				data-finding-id={finding.id}
				data-kind={finding.kind ?? ""}
				data-tier={finding.tier ?? ""}
				data-score={fixed(finding.score ?? Number.NaN)}
				$status={statusOf(finding.kind ?? "")}
				heading={
					<>
						<SubtleText>{localLabel}</SubtleText> {finding.left?.name ?? "—"} <SubtleText>vs</SubtleText>{" "}
						<SubtleText>{canonicalLabel}</SubtleText> {headline}
					</>
				}
				actions={
					<>
						{finding.label ? <Chip $status={statusOf(finding.kind ?? "")}>{finding.label}</Chip> : null}
						<Chip $status="accent" $nowrap>
							{fixed(finding.score ?? Number.NaN)}
						</Chip>
						{Number.isFinite(weakest) ? (
							<Chip $status={statusOf(finding.kind ?? "")} $nowrap>
							weakest member score {fixed(weakest ?? Number.NaN)}
							</Chip>
						) : null}
						{note}
						<Nav prev={prev} next={next} groupHref={groupHref} hrefOf={hrefOf} />
					</>
				}
			>
				<Locs>
					<span
						data-testid="pair-loc-a"
						data-path={finding.left?.path ?? ""}
						data-line={finding.left?.line ?? ""}
					>
						{localLabel} <Loc>{location(finding.left)}</Loc>
					</span>
					<span
						data-testid="pair-loc-b"
						data-path={finding.right?.path ?? ""}
						data-line={finding.right?.line ?? ""}
					>
						{canonicalLabel} <Loc>{location(finding.right)}</Loc>
					</span>
				</Locs>
				{switches.length > 0 ? (
					<Switcher
						data-testid="member-switcher"
						data-count={switches.length}
						data-canonical={entityId(finding.left)}
					>
						{membersLabel ? (
							<SwitcherLabel data-testid="member-switcher-label">{membersLabel}</SwitcherLabel>
						) : null}
						{switches.map((member) => (
							<MemberTab
								key={member.id}
								href={hrefOf(member.id)}
								$active={member.id === activeId}
								data-testid="member-tab"
								data-member={entityId(member)}
								data-finding-id={member.id}
								data-score={fixed(member.score ?? Number.NaN)}
								data-line={member.line ?? ""}
								aria-current={member.id === activeId ? "true" : undefined}
								onClick={
									onSelect === undefined
										? undefined
										: (event: React.MouseEvent<HTMLAnchorElement>) => {
												event.preventDefault();
												onSelect(member.id);
										  }
								}
							>
								<strong>{member.name ?? "—"}</strong>
								<MemberMeta>
									{ellipsisPath(member.path, 2)}:{member.line ?? "?"} · {fixed(member.score ?? Number.NaN)}
								</MemberMeta>
							</MemberTab>
						))}
					</Switcher>
				) : null}
				{pair === undefined ? (
					finding.body ? (
						<Body>{finding.body}</Body>
					) : (
						<Stand>This finding has no side-by-side diff.</Stand>
					)
				) : (
					<PairPane
						pair={pair}
						message={finding.message}
						decision={finding.decision}
						modes={modes}
						revealed
						snapshotDeps={snapshotDeps}
						tokenize={tokenize}
						engine={engine}
						cliNote={cliNote}
						defaultMode={defaultMode}
						signatureNote={signatureNote}
					/>
				)}
			</Panel>
		</>
	);
};
