UNITS = [
    unit("HostStand.free_tables", about="lists the free tables", match=[r"\bfree tables\b"]),
    unit("HostStand.best_table", about="picks a table for a party", match=[r"\bpicks? (a|the) table\b", r"\bbest table\b"]),
    unit("HostStand.seat_next", about="seats the next party", match=[r"\bseat(s|ing)? (the )?(next|a) part(y|ies)\b"]),
    unit("HostStand.leave", about="frees a table when its party leaves", match=[r"\bparty leaves\b"]),
    unit("Waitlist.add", about="puts a party on the waitlist", match=[r"\badds? a party\b"]),
    unit("Waitlist.in_order", about="puts the waiting parties in order", match=[r"\bvips?\b"]),
    unit("Waitlist.remove", about="takes a party off the waitlist", match=[r"\boff the (wait)?list\b", r"\bdisappears?\b"]),
    unit("Waitlist.position", about="finds a party's place in line", match=[r"\bplace in line\b"]),
]

RULES = [
    rule("best_fit", "HostStand.best_table", 2,
         say="picks the fitting table with the fewest seats",
         naive="picks the first table that fits",
         ask="Which table does a party get when several are big enough?",
         match=[r"\b(fewest|smallest|least|minimum) .{0,20}\b(seats|table|chairs)\b", r"\bsmallest\b", r"\bmin\(fits",
                r"\b(small|smaller) (table|one)\b", r"\b(big|bigger|large|larger) table\b.{0,40}\b(free|left|keep|kept|save|other)\b"],
         like=["don't give two people the big table when a small one is free",
               "choose the table that leaves the fewest empty chairs"]),
    rule("keep_looking", "HostStand.seat_next", 1,
         say="goes on to the next party when the first one doesn't fit",
         naive="gives up when the first party doesn't fit",
         ask="What happens when the party at the front doesn't fit anywhere?",
         match=[r"\b(next|later|following|other) (party|parties|group|guests|one)\b", r"`continue`",
                r"\b(keep|keeps|go on|goes on|skip)\b.{0,40}\b(place|looking|line|party|next)\b", r"\bfront party\b",
                r"\b(further|farther) (back|behind|down)\b", r"\bbehind (it|them|the first)\b", r"\breturn none\b.{0,30}\b(inside|after|end|loop|early)\b"],
         like=["if the first group is too big for the free tables, try the group behind it",
               "don't return None inside the loop, somebody further back may fit"]),
    rule("two_smiths", "Waitlist.remove", 3,
         say="removes exactly the party that was seated",
         naive="removes every party with the same name",
         ask="Are two parties with the same name the same party?",
         match=[r"\b(same|share\w*|equal) .{0,20}\bnames?\b", r"\bis not party\b", r"\b(exactly|only|just) (this|that|the) (one |same )?(party|object)\b",
                r"\bidentity\b", r"\bdifferent parties\b", r"\bnot by name\b",
                r"\b(two|2) (smiths|parties)\b", r"\bnot (by |on |with |just )?(its|the|their) names?\b", r"\bitself\b"],
         like=["there can be two Smiths in line, take only the one off the list that got a table",
               "compare the party itself and not its name"]),
]

FOLLOWUPS = [
    "A big party can wait for ever while small ones are seated. How would you prevent that?",
    "Two hosts use the stand at the same time. What can go wrong in `seat_next`, and what would you do about it?",
    "Two free tables could be pushed together for a big party. What would have to change?",
]

TRY = """python -c "from host import HostStand; from models import Table; print(HostStand([Table(1, 8), Table(2, 4)]).best_table(3))" """
