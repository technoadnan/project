/* The five steps, how long each may take, and what helps in every problem. */
export const STEPS = [
  { id: "req", name: "Requirements", short: "Requirements", first: 6, redo: 5, goal: "Agree on what to build, and on how good it has to be.",
    hints: ["Three things a user can do. Write “Users can …”.", "Three or four qualities, each with a number: speed, load, how old data may be, what may never go wrong.", "Say what you leave out."] },
  { id: "ent", name: "Core entities", short: "Entities", first: 3, redo: 2, goal: "The nouns of the system. Names only, no columns yet.",
    hints: ["Read your requirements again and underline the nouns.", "Which of them have to be stored, and which are only events passing by?"] },
  { id: "api", name: "API design", short: "API", first: 6, redo: 4, goal: "One endpoint for each functional requirement.",
    hints: ["Go through the functional requirements one by one.", "Who is the user? Take it from the login, never from the request body.", "Does anything have to be pushed to the client?", "What happens if the client sends the same request twice?"] },
  { id: "hld", name: "High-level design", short: "Design", first: 16, redo: 13, goal: "The simplest drawing that makes every endpoint work.",
    hints: ["Take the first endpoint and draw the boxes it passes, from the client to the data. Then the next.", "Write the important columns next to each database.", "Say what each box is for while you draw it.", "See a problem? Note it at the side, and go on."] },
  { id: "deep", name: "Deep dives", short: "Deep dives", first: 14, redo: 11, goal: "Go through your non-functional requirements and show how each one is met.",
    hints: ["Which box fails first at ten times the load?", "Where can two things happen at the same moment?", "What if this box dies in the middle of a request?", "For each: two options, the one you take, and what it costs."] },
];
export const LENGTH = { first: 45, redo: 35 };
