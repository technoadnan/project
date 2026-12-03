from dataclasses import dataclass


@dataclass
class Party:
    name: str
    size: int
    vip: bool = False


@dataclass
class Table:
    number: int
    seats: int
