import type { CurriculumCourse, CurriculumVersionSnapshot } from '../types/skillquest';

export const PYTHON_FOUNDATIONS_COURSE_ID = 'course-python-foundations';

export const PYTHON_FOUNDATIONS_COURSE: CurriculumCourse = {
  id: PYTHON_FOUNDATIONS_COURSE_ID,
  slug: 'python-foundations-beginner-to-practical',
  title: 'Python Foundations – Beginner to Practical',
  subtitle:
    'A structured 6-week Python engineering path modeled on the classic CS50P syllabus progression—with original lessons, hands-on coding exercises, unit testing, and a tested capstone.',
  description:
    'Master Python step by step from writing your first variable and clean conditional logic through loops, error recovery, external libraries, pytest unit testing, file/CSV automation, regular expressions, and object-oriented programming. Every week culminates in a practical mini-project and culminates in a verified Capstone Project.',
  categoryId: 'programming-software',
  level: 'Beginner',
  durationWeeks: 6,
  estimatedHours: 36,
  status: 'published',
  currentVersion: '1.0.0',
  authorHandle: 'waeliame',
  isFreePreviewCourse: true,
  officialReferenceUrl: 'https://cs50.harvard.edu/python/',
  attributionNotice:
    'Curriculum structure inspired by the public CS50P syllabus progression (cs50.harvard.edu/python). All lessons, code examples, exercises, quizzes, and projects in SkillQuest are 100% original educational works.',
  certificateTitle: 'Python Foundations Verified Practical Builder',
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-08T12:00:00.000Z',
  publishedAt: '2026-12-08T12:00:00.000Z',
  resources: [
    {
      id: 'res-cs50p-ref',
      title: "Harvard CS50's Introduction to Programming with Python (Syllabus Reference)",
      url: 'https://cs50.harvard.edu/python/',
      resourceType: 'syllabus_reference',
      licenseName: 'CS50 Reference Link (Official Site)',
      attribution: 'Harvard CS50 — external study syllabus reference only; all SkillQuest lessons are original.',
    },
    {
      id: 'res-python-docs',
      title: 'Official Python 3 Tutorial & Standard Library Documentation',
      url: 'https://docs.python.org/3/tutorial/',
      resourceType: 'official_docs',
      licenseName: 'PSF License',
      attribution: 'Python Software Foundation Official Documentation.',
    },
    {
      id: 'res-pytest-docs',
      title: 'pytest Official Getting Started Guide',
      url: 'https://docs.pytest.org/en/stable/getting-started.html',
      resourceType: 'tool',
      licenseName: 'MIT License',
      attribution: 'pytest-dev team.',
    },
    {
      id: 'res-pep8',
      title: 'PEP 8 – Style Guide for Python Code',
      url: 'https://peps.python.org/pep-0008/',
      resourceType: 'article',
      licenseName: 'Public Domain / PSF',
      attribution: 'Python Enhancement Proposals.',
    },
  ],
  modules: [
    // =========================================================================
    // WEEK 1: FUNCTIONS, VARIABLES & CONDITIONALS
    // =========================================================================
    {
      id: 'mod-py-w1',
      courseId: PYTHON_FOUNDATIONS_COURSE_ID,
      weekNumber: 1,
      orderIndex: 1,
      title: 'Week 1 · Functions, Variables, Strings & Conditionals',
      summary:
        'Start from zero: take user input, clean and format strings, convert numeric types safely, write reusable functions with return values, and branch program flow with boolean expressions.',
      learningObjectives: [
        'Store text, integer, and floating-point values cleanly with descriptive snake_case names.',
        'Format strings using f-strings and clean messy user input with .strip() and .title().',
        'Define custom functions with parameters, default values, and return statements.',
        'Control decision flow accurately using if, elif, else, match, and boolean operators.',
      ],
      lessons: [
        {
          id: 'les-py-w1-1',
          moduleId: 'mod-py-w1',
          orderIndex: 1,
          title: 'Variables, Input, String Methods & Numbers',
          estimatedMinutes: 30,
          xpReward: 60,
          prerequisiteLessonId: null,
          learningObjectives: [
            'Read text from input() and sanitize leading/trailing spaces.',
            'Interpolate expressions into output cleanly using f-strings.',
            'Distinguish str, int, and float types and perform explicit type conversion.',
          ],
          contentMarkdown: `### Why Clean Input Matters
Every interactive Python script starts by receiving raw text from a person via \`input()\`. Because humans frequently add accidental spaces or mixed capitalization (like \`"  sara  "\`), raw \`input()\` always returns a \`str\` that should be normalized before processing.

### Core Tools in Your Week 1 Toolkit
1. **Chained String Methods**: Calling \`name = input("Name: ").strip().title()\` removes outer whitespace and converts words to Title Case in one readable line.
2. **f-Strings**: Prefix a string with \`f\` (\`f"Welcome, {name}"\`) so variables and even formatting specifiers like \`{total:.2f}\` render cleanly.
3. **Explicit Numeric Casting**: \`input("Quantity: ")\` returns \`"3"\` (text), not \`3\` (number). Wrap it in \`int(...)\` for whole counts or \`float(...)\` for decimals such as prices or Pi micro-payments.

### Common Beginner Pitfall
Adding \`"5" + "2"\` evaluates to \`"52"\` (string concatenation), whereas \`int("5") + int("2")\` evaluates to \`7\`. Always check what type your variable holds before doing math.`,
          codeExamples: [
            {
              id: 'ex-py-w1-1a',
              title: 'Sanitizing User Names & Formatting Currency Totals',
              language: 'python',
              code: `raw_name = input("Pioneer name: ")
clean_name = raw_name.strip().title()

qty = int(input("Items count: "))
unit_price = float(input("Unit price (Pi): "))
total = qty * unit_price

print(f"Receipt for {clean_name}: {qty} items = {total:.4f} Pi")`,
              explanation:
                '.strip() trims accidental spaces, .title() normalizes capitalization, and :.4f locks decimal output to 4 places.',
            },
          ],
          exercise: {
            id: 'exe-py-w1-1',
            title: 'Pioneer Badge Formatter & Fee Converter',
            prompt:
              'Complete format_badge(raw_name, score_text) so it strips spaces, converts raw_name to Title Case, converts score_text (a numeric string like "84.5") to a float, adds a +5.5 bonus, and returns: "Pioneer <Name> · Score: <result>".',
            starterCode: `def format_badge(raw_name: str, score_text: str) -> str:
    # 1. Clean raw_name using .strip() and .title()
    # 2. Convert score_text to float and add 5.5
    # 3. Return formatted f-string with 1 decimal place
    pass


if __name__ == "__main__":
    print(format_badge("  layla hassan ", "84.5"))`,
            expectedBehavior:
              'Calling format_badge("  layla hassan ", "84.5") returns "Pioneer Layla Hassan · Score: 90.0".',
            hints: [
              'Start with clean_name = raw_name.strip().title().',
              'Use total = float(score_text) + 5.5 to avoid string concatenation.',
              'Format the decimal neatly with {total:.1f} inside your f-string.',
            ],
            rubric: [
              'Uses .strip() and .title() on raw_name without mutating input expectations.',
              'Converts score_text via float() before numeric addition.',
              'Returns (not merely prints) the exact formatted badge string.',
            ],
          },
          quiz: {
            id: 'quiz-py-w1-1',
            title: 'Quick Check · Strings, Casting & f-Strings',
            passingScore: 70,
            questions: [
              {
                id: 'q-w1-1-1',
                prompt: 'What data type does Python’s built-in input() function always return?',
                options: ['int', 'str', 'bool', 'Auto-detected numeric or text'],
                correctIndex: 1,
                explanation:
                  'input() always returns a string (str), even when the user types digits such as "42". You must cast with int() or float() before arithmetic.',
              },
              {
                id: 'q-w1-1-2',
                prompt: 'What does "  ali ben ".strip().title() evaluate to?',
                options: ['"  Ali Ben "', '"aliben"', '"Ali Ben"', '"ALI BEN"'],
                correctIndex: 2,
                explanation:
                  '.strip() removes outer whitespace and .title() capitalizes the first letter of each word, yielding "Ali Ben".',
              },
              {
                id: 'q-w1-1-3',
                prompt: 'Which expression rounds a float x to exactly 2 decimal places inside an f-string?',
                options: ['f"{x:.2f}"', 'f"{x:2d}"', 'f"{round(x)}"', 'f"{x%2}"'],
                correctIndex: 0,
                explanation:
                  'The format specifier :.2f displays a floating-point value with 2 fixed digits after the decimal point.',
              },
            ],
          },
        },
        {
          id: 'les-py-w1-2',
          moduleId: 'mod-py-w1',
          orderIndex: 2,
          title: 'Custom Functions, Scope & Return Values',
          estimatedMinutes: 30,
          xpReward: 65,
          prerequisiteLessonId: 'les-py-w1-1',
          learningObjectives: [
            'Break programs into cohesive functions organized under a main() entry point.',
            'Understand the crucial difference between printing inside a function and returning a value.',
            'Use parameters and default arguments to keep functions reusable.',
          ],
          contentMarkdown: `### Designing Functions That Compose
Instead of writing one long script top-to-bottom, experienced Python developers organize logic into named functions. A standard pattern puts orchestration inside \`def main():\` and helper calculations in smaller functions below it.

### \`return\` vs \`print()\`
- \`print()\` displays text on the screen for a human to read, then gives **\`None\`** back to the caller.
- \`return\` sends an actual value back so another function, variable, or automated unit test can reuse it.

### Guarding Script Execution
Adding \`if __name__ == "__main__": main()\` at the bottom ensures your functions can later be imported by test files without running interactive prompts automatically.`,
          codeExamples: [
            {
              id: 'ex-py-w1-2a',
              title: 'Structuring main() and Returning Calculated Values',
              language: 'python',
              code: `def main():
    usd = float(input("Amount in USD: "))
    converted = usd_to_pi(usd, rate=3.14)
    print(f"Estimated value: {converted:.2f} Pi")


def usd_to_pi(amount: float, rate: float = 1.0) -> float:
    return amount / rate


if __name__ == "__main__":
    main()`,
              explanation:
                'usd_to_pi accepts a default parameter (rate=1.0) and returns a float so main() handles display independently.',
            },
          ],
          exercise: {
            id: 'exe-py-w1-2',
            title: 'Reusable Tip & Split Calculator',
            prompt:
              'Write two helper functions: dollars_to_float(d) that turns "$48.50" into 48.5, and calculate_share(bill, people=2, tip_percent=15) that computes each person’s total share including tip, rounded to 2 decimals.',
            starterCode: `def dollars_to_float(text: str) -> float:
    # Remove leading '$' if present and convert to float
    pass


def calculate_share(bill: float, people: int = 2, tip_percent: float = 15) -> float:
    # Return per-person share rounded to 2 decimal places
    pass


if __name__ == "__main__":
    total = dollars_to_float("$48.50")
    print(calculate_share(total, people=2, tip_percent=15))`,
            expectedBehavior:
              'dollars_to_float("$48.50") returns 48.5, and calculate_share(48.5, 2, 15) returns 27.89.',
            hints: [
              'Use text.strip().lstrip("$") before calling float(...).',
              'Total with tip is bill * (1 + tip_percent / 100).',
              'Use round(..., 2) before returning the float.',
            ],
            rubric: [
              'Strips "$" cleanly without failing if whitespace is present.',
              'Correctly applies default parameters people=2 and tip_percent=15.',
              'Returns numeric float values rather than printing inside helpers.',
            ],
          },
          quiz: {
            id: 'quiz-py-w1-2',
            title: 'Quick Check · Functions & Scope',
            passingScore: 70,
            questions: [
              {
                id: 'q-w1-2-1',
                prompt: 'If a function calls print(10) and has no return statement, what value does result = fn() store?',
                options: ['10', '"10"', 'None', '0'],
                correctIndex: 2,
                explanation: 'Any Python function without an explicit return statement implicitly returns None.',
              },
              {
                id: 'q-w1-2-2',
                prompt: 'Why use if __name__ == "__main__": before calling main()?',
                options: [
                  'It speeds up arithmetic by 2x.',
                  'It prevents main() from auto-running when another file imports helper functions.',
                  'Python forbids functions without that exact line.',
                  'It converts strings into integers automatically.',
                ],
                correctIndex: 1,
                explanation:
                  'When a file is imported by pytest or another module, __name__ equals the module name, not "__main__".',
              },
              {
                id: 'q-w1-2-3',
                prompt: 'What happens if a variable x = 5 is created only inside helper_a() and accessed inside main()?',
                options: [
                  'main() reads 5 automatically.',
                  'Python raises a NameError because x is local to helper_a().',
                  'x becomes 0 inside main().',
                  'x is appended to sys.argv.',
                ],
                correctIndex: 1,
                explanation: 'Local variables inside a function exist only within that function scope unless returned.',
              },
            ],
          },
        },
        {
          id: 'les-py-w1-3',
          moduleId: 'mod-py-w1',
          orderIndex: 3,
          title: 'Conditionals, Boolean Logic & match Statements',
          estimatedMinutes: 35,
          xpReward: 70,
          prerequisiteLessonId: 'les-py-w1-2',
          learningObjectives: [
            'Evaluate multi-branch business rules accurately using if / elif / else.',
            'Combine conditions safely with and, or, not, and chained range comparisons.',
            'Use match / case cleanly for discrete string commands or status codes.',
          ],
          contentMarkdown: `### Writing Bug-Free Decision Branches
Conditionals let your code inspect inputs and pick exactly one valid path:
- Order conditions from **most specific to most general** (for example, check \`>= 90\` before \`>= 80\`).
- Python supports natural math range checks like \`if 0 <= score <= 100:\`.
- Boolean helper functions (commonly named \`is_valid(...)\` or \`can_unlock(...)\`) return \`True\` or \`False\` directly—e.g. \`return age >= 18\`.

### Structural Pattern Matching (\`match\`)
For exact command routing (like \`"starter"\`, \`"growth"\`, \`"pro"\`), \`match\` makes choices cleaner than long \`elif\` chains, and \`case _:\` handles any unrecognized option safely.`,
          codeExamples: [
            {
              id: 'ex-py-w1-3a',
              title: 'Range Checks & Structural match Routing',
              language: 'python',
              code: `def classify_tier(xp: int) -> str:
    if xp >= 1000:
        return "Master"
    elif 500 <= xp < 1000:
        return "Specialist"
    elif 100 <= xp < 500:
        return "Explorer"
    return "Starter"


def plan_badge(tier: str) -> str:
    match tier.lower().strip():
        case "pro":
            return "Full Live Voice + All Tracks"
        case "growth":
            return "All 10 Domains Unlocked"
        case "starter":
            return "Starter Track Unlocked"
        case _:
            return "Free Preview"`,
              explanation:
                'Chained comparisons (500 <= xp < 1000) improve readability while match / case handles discrete plan names cleanly.',
            },
          ],
          exercise: {
            id: 'exe-py-w1-3',
            title: 'File Extension MIME Classifier',
            prompt:
              'Implement detect_mime_type(filename) so it extracts the file extension case-insensitively (ignoring spaces) and returns "image/png" for .png, "image/jpeg" for .jpg/.jpeg, "application/pdf" for .pdf, "text/plain" for .txt, or "application/octet-stream" otherwise.',
            starterCode: `def detect_mime_type(filename: str) -> str:
    # Handle case-insensitivity and outer spaces cleanly
    pass


if __name__ == "__main__":
    for sample in ["report.PDF", " avatar.jpg ", "notes.txt", "archive.zip"]:
        print(sample, "->", detect_mime_type(sample))`,
            expectedBehavior:
              'Returns "application/pdf" for "report.PDF", "image/jpeg" for " avatar.jpg ", and "application/octet-stream" for "archive.zip".',
            hints: [
              'Normalize with cleaned = filename.strip().lower().',
              'Use .endswith(".pdf") or split on "." carefully.',
              'A clean match / case or if / elif chain handles both .jpg and .jpeg.',
            ],
            rubric: [
              'Normalizes whitespace and casing before matching.',
              'Maps both .jpg and .jpeg to "image/jpeg".',
              'Always returns "application/octet-stream" as the safe fallback.',
            ],
          },
          quiz: {
            id: 'quiz-py-w1-3',
            title: 'Quick Check · Conditionals & Boolean Logic',
            passingScore: 70,
            questions: [
              {
                id: 'q-w1-3-1',
                prompt: 'Which boolean expression is equivalent to: x >= 10 and x <= 20?',
                options: ['10 <= x <= 20', '10 < x > 20', 'x in (10, 20)', 'x == 10 or 20'],
                correctIndex: 0,
                explanation:
                  'Python supports chained comparisons like 10 <= x <= 20, whereas `x == 10 or 20` is a classic bug that always evaluates truthy.',
              },
              {
                id: 'q-w1-3-2',
                prompt: 'What is the common beginner bug in: `if role == "admin" or "editor":`?',
                options: [
                  'SyntaxError',
                  '"editor" is a non-empty string so it is always truthy, making the condition always True.',
                  'It checks only "editor".',
                  'or cannot compare strings.',
                ],
                correctIndex: 1,
                explanation:
                  'You must write `role == "admin" or role == "editor"` (or `role in ("admin", "editor")`).',
              },
              {
                id: 'q-w1-3-3',
                prompt: 'In a match statement, what does `case _:` represent?',
                options: [
                  'An empty string match',
                  'A wildcard default branch matching anything not matched above',
                  'An exception handler',
                  'Loop termination',
                ],
                correctIndex: 1,
                explanation: '`_` acts as the catch-all wildcard pattern in Python structural pattern matching.',
              },
            ],
          },
        },
      ],
      project: {
        id: 'proj-py-w1',
        title: 'Week 1 Mini-Project · Smart Pioneer Receipt & Fee Calculator',
        isCapstone: false,
        xpReward: 120,
        description:
          'Build a clean CLI receipt builder that accepts a learner name, item category, item count, and unit price in Pi, validates tier discounts with conditionals, and prints a crisp multi-line formatted invoice.',
        deliverables: [
          'Separate helper functions: normalize_name(), calculate_discount(subtotal, tier), and format_receipt().',
          'Apply 0% discount for Free, 5% for Starter, and 15% for Growth/Pro.',
          'Format all Pi totals strictly to 4 decimal places.',
        ],
        starterFiles: {
          'receipt.py': `def normalize_name(raw_name: str) -> str:
    return raw_name.strip().title()


def calculate_discount(subtotal: float, tier: str) -> float:
    # Return discount rate (0.0, 0.05, or 0.15)
    pass


def format_receipt(name: str, qty: int, unit_pi: float, tier: str) -> str:
    # Compute subtotal, discount, final_total and return formatted receipt
    pass`,
        },
        rubric: [
          'Uses modular pure functions with type hints and clear return values.',
          'Correctly handles case-insensitive tier strings via conditionals or match.',
          'Formats currency values consistently to 4 decimal places.',
        ],
      },
    },

    // =========================================================================
    // WEEK 2: LOOPS, COLLECTIONS & EXCEPTIONS
    // =========================================================================
    {
      id: 'mod-py-w2',
      courseId: PYTHON_FOUNDATIONS_COURSE_ID,
      weekNumber: 2,
      orderIndex: 2,
      title: 'Week 2 · Loops, Lists, Dictionaries & Exceptions',
      summary:
        'Automate repetitive tasks with while and for loops, model structured records with lists and dicts, and protect programs from crashing on bad input using try/except.',
      learningObjectives: [
        'Repeat actions until valid input arrives using while loops with break/continue.',
        'Iterate over lists and dictionaries cleanly using for loops, range(), and .items().',
        'Recover gracefully from ValueError, KeyError, and ZeroDivisionError using try/except/else.',
      ],
      lessons: [
        {
          id: 'les-py-w2-1',
          moduleId: 'mod-py-w2',
          orderIndex: 4,
          title: 'while Loops, for Loops, Lists & Dictionaries',
          estimatedMinutes: 35,
          xpReward: 70,
          prerequisiteLessonId: 'les-py-w1-3',
          learningObjectives: [
            'Validate interactive loops cleanly with while True + break.',
            'Manipulate Python lists (.append, slicing, len) and dictionaries (key-value lookup with .get).',
            'Process structured lists of dictionaries in tabular summaries.',
          ],
          contentMarkdown: `### Choosing the Right Loop
- Use **\`for\`** when iterating over a known sequence (characters in a string, items in a list, or \`range(n)\`).
- Use **\`while\`** when repeating until a condition changes—most commonly re-prompting a user until they enter valid input.

### Lists & Dictionaries Together
A \`list\` preserves ordered items (\`courses = ["Python", "SQL", "AI"]\`). A \`dict\` maps unique keys to values (\`rates = {"starter": 0.0569, "growth": 0.0921}\`). Prefer \`.get(key, default)\` when looking up optional keys so missing items return \`None\` or a safe default rather than crashing with \`KeyError\`.`,
          codeExamples: [
            {
              id: 'ex-py-w2-1a',
              title: 'Looping Over Structured Lesson Records',
              language: 'python',
              code: `lessons = [
    {"title": "Variables", "xp": 60, "done": True},
    {"title": "Loops", "xp": 70, "done": True},
    {"title": "Exceptions", "xp": 75, "done": False},
]

earned = 0
for idx, item in enumerate(lessons, start=1):
    status = "DONE" if item["done"] else "NEXT"
    print(f"{idx}. {item['title']} [{status}]")
    if item["done"]:
        earned += item["xp"]

print(f"Total XP earned: {earned}")`,
              explanation:
                'enumerate(..., start=1) gives both a 1-based step index and each dict record without manual counter bugs.',
            },
          ],
          exercise: {
            id: 'exe-py-w2-1',
            title: 'CamelCase to snake_case Converter & Cart Totals',
            prompt:
              'Implement to_snake_case(camel) that loops through every character: whenever a character is uppercase, prepend "_" and convert it to lowercase. Also implement sum_inventory(items, prices) summing total cost safely using prices.get(name, 0).',
            starterCode: `def to_snake_case(camel: str) -> str:
    # Iterate characters and insert '_' before uppercase letters (except at index 0)
    pass


def sum_inventory(cart: list[str], prices: dict[str, float]) -> float:
    # Sum prices safely using .get()
    pass


if __name__ == "__main__":
    print(to_snake_case("preferredFirstName"))
    print(sum_inventory(["notebook", "pen", "unknown"], {"notebook": 4.5, "pen": 1.25}))`,
            expectedBehavior:
              'to_snake_case("preferredFirstName") returns "preferred_first_name"; sum_inventory returns 5.75.',
            hints: [
              'Check ch.isupper() while iterating with enumerate(camel).',
              'Ignore unknown items cleanly by using prices.get(item, 0.0).',
            ],
            rubric: [
              'Produces clean snake_case without leading underscores.',
              'Safely skips or zeroes missing dictionary keys without raising KeyError.',
            ],
          },
          quiz: {
            id: 'quiz-py-w2-1',
            title: 'Quick Check · Loops & Collections',
            passingScore: 70,
            questions: [
              {
                id: 'q-w2-1-1',
                prompt: 'Which method retrieves a value from dictionary `d` without crashing if the key does not exist?',
                options: ['d[key]', 'd.get(key, 0)', 'd.find(key)', 'd.pop_safe(key)'],
                correctIndex: 1,
                explanation: 'dict.get(key, default) returns the default value when the key is missing instead of raising KeyError.',
              },
              {
                id: 'q-w2-1-2',
                prompt: 'What numbers does `range(1, 5)` yield in a for loop?',
                options: ['1, 2, 3, 4, 5', '0, 1, 2, 3, 4', '1, 2, 3, 4', '2, 3, 4, 5'],
                correctIndex: 2,
                explanation: 'range(start, stop) includes start and stops just before stop.',
              },
              {
                id: 'q-w2-1-3',
                prompt: 'Which keyword skips the rest of the current loop iteration and jumps to the next iteration?',
                options: ['break', 'pass', 'continue', 'return'],
                correctIndex: 2,
                explanation: '`continue` jumps immediately to the next loop cycle, whereas `break` exits the loop completely.',
              },
            ],
          },
        },
        {
          id: 'les-py-w2-2',
          moduleId: 'mod-py-w2',
          orderIndex: 5,
          title: 'Defending Against Runtime Errors with try / except',
          estimatedMinutes: 30,
          xpReward: 75,
          prerequisiteLessonId: 'les-py-w2-1',
          learningObjectives: [
            'Catch specific exception types (ValueError, ZeroDivisionError, KeyError) instead of bare except.',
            'Combine try / except / else inside validation loops.',
            'Raise clear exceptions intentionally when caller inputs violate domain invariants.',
          ],
          contentMarkdown: `### Failing Gracefully Instead of Crashing
No matter how friendly your prompt is, users eventually type \`"ten"\` when asked for a number, or \`0\` as a divisor. Wrapping only the risky conversion lines inside \`try:\` lets you catch \`ValueError\` cleanly.

### Anatomy of \`try / except / else\`
1. **\`try:\`** Put ONLY the lines that might raise an expected error.
2. **\`except ValueError:\`** Handle the failure gently—or \`continue\` your \`while\` loop to ask again.
3. **\`else:\`** Runs ONLY if no exception occurred, keeping happy-path returns clean.

Never write bare \`except:\`—catching specific errors ensures genuine typos or bugs aren't silently swallowed.`,
          codeExamples: [
            {
              id: 'ex-py-w2-2a',
              title: 'Safe Percentage Calculator Using try / except / else',
              language: 'python',
              code: `def parse_fraction_percent(fraction: str) -> int:
    parts = fraction.split("/")
    if len(parts) != 2:
        raise ValueError("Expected X/Y format")
    x = int(parts[0])
    y = int(parts[1])
    if y == 0:
        raise ZeroDivisionError("Denominator cannot be zero")
    if x < 0 or x > y:
        raise ValueError("Numerator cannot exceed denominator")
    return round((x / y) * 100)`,
              explanation:
                'Validating denominator zero and bounds explicitly produces clear error types that callers and tests can inspect.',
            },
          ],
          exercise: {
            id: 'exe-py-w2-2',
            title: 'Resilient Fraction Gauge & Safe Division',
            prompt:
              'Complete safe_gauge(fraction_str) so it parses "X/Y" using split("/"), handles invalid integers or 0 denominators gracefully without crashing, returns "E" when <= 1%, "F" when >= 99%, or "<n>%" otherwise, and returns "INVALID" if the format/values are invalid (or X > Y or negative).',
            starterCode: `def safe_gauge(fraction_str: str) -> str:
    # Handle malformed strings, ValueError, ZeroDivisionError, and out-of-range X > Y
    pass


if __name__ == "__main__":
    for test in ["3/4", "1/100", "99/100", "4/0", "cat/dog", "5/3"]:
        print(test, "->", safe_gauge(test))`,
            expectedBehavior:
              '"3/4" -> "75%", "1/100" -> "E", "99/100" -> "F", and invalid inputs ("4/0", "cat/dog", "5/3") return "INVALID".',
            hints: [
              'Split once with parts = fraction_str.strip().split("/") and verify len(parts) == 2.',
              'Wrap int(parts[0]) and int(parts[1]) inside try ... except ValueError.',
              'Check y <= 0 or x < 0 or x > y before dividing.',
            ],
            rubric: [
              'Catches specific exceptions without bare except.',
              'Correctly checks E (<= 1%) and F (>= 99%) thresholds.',
              'Rejects negative numbers, zero denominators, and fractions > 1.',
            ],
          },
          quiz: {
            id: 'quiz-py-w2-2',
            title: 'Quick Check · Exceptions',
            passingScore: 70,
            questions: [
              {
                id: 'q-w2-2-1',
                prompt: 'Which exception is raised by int("abc")?',
                options: ['TypeError', 'NameError', 'ValueError', 'KeyError'],
                correctIndex: 2,
                explanation: '"abc" is the right type (str) for int(), but its value cannot be parsed as a base-10 integer -> ValueError.',
              },
              {
                id: 'q-w2-2-2',
                prompt: 'When does the `else:` block after a `try / except` run?',
                options: [
                  'Always, even if an error occurred',
                  'Only when an exception was caught',
                  'Only if the try block succeeded without raising an exception',
                  'Only inside while loops',
                ],
                correctIndex: 2,
                explanation: 'The `else:` clause executes solely when the `try` suite raises no exception.',
              },
              {
                id: 'q-w2-2-3',
                prompt: 'Why should you avoid bare `except:` clauses in Python?',
                options: [
                  'It makes loops infinite.',
                  'It hides unexpected bugs and catches KeyboardInterrupt/SystemExit.',
                  'Python forbids bare except in Python 3.',
                  'It doubles memory usage.',
                ],
                correctIndex: 1,
                explanation: 'Catching specific exceptions like ValueError ensures unexpected programming mistakes remain visible.',
              },
            ],
          },
        },
      ],
      project: {
        id: 'proj-py-w2',
        title: 'Week 2 Mini-Project · Pi Marketplace Order Ledger',
        isCapstone: false,
        xpReward: 130,
        description:
          'Build an interactive order tally engine that tracks item counts in a dictionary, rejects unknown items or non-integer quantities using try/except, and prints an alphabetically sorted summary invoice.',
        deliverables: [
          'Read an ordered sequence of item entries (with optional counts) into an aggregated dict.',
          'Use try/except to skip malformed entries while warning clearly.',
          'Output sorted line items with subtotals and grand Pi total.',
        ],
        starterFiles: {
          'ledger.py': `MENU = {
    "Starter Pass": 0.0569,
    "Growth Pass": 0.0921,
    "Pro Live Pass": 0.314,
}


def record_orders(entries: list[str]) -> dict[str, int]:
    # Tally valid item names case-insensitively
    pass`,
        },
        rubric: [
          'Uses a dictionary cleanly to aggregate counts.',
          'Handles unknown items and bad types gracefully without crashing.',
          'Produces deterministic sorted invoice output.',
        ],
      },
    },

    // =========================================================================
    // WEEK 3: LIBRARIES, MODULARITY & UNIT TESTING
    // =========================================================================
    {
      id: 'mod-py-w3',
      courseId: PYTHON_FOUNDATIONS_COURSE_ID,
      weekNumber: 3,
      orderIndex: 3,
      title: 'Week 3 · Libraries, CLI Arguments & Unit Testing (pytest)',
      summary:
        'Stand on Python’s rich standard library and third-party packages, write your own reusable modules, and verify correctness automatically using pytest assertions.',
      learningObjectives: [
        'Import standard library modules cleanly (random, statistics, sys, json).',
        'Parse structured JSON payloads safely and handle missing fields.',
        'Author automated unit tests with pytest and understand testable pure-function design.',
      ],
      lessons: [
        {
          id: 'les-py-w3-1',
          moduleId: 'mod-py-w3',
          orderIndex: 6,
          title: 'Standard Libraries, Custom Modules & JSON Data',
          estimatedMinutes: 30,
          xpReward: 75,
          prerequisiteLessonId: 'les-py-w2-2',
          learningObjectives: [
            'Use random, statistics, and json modules from Python’s standard library.',
            'Handle CLI arguments via sys.argv and exit early cleanly on invalid argument counts.',
            'Separate pure computation into reusable importable modules.',
          ],
          contentMarkdown: `### Never Reinvent Solved Problems
Python ships "batteries included": \`random\` handles shuffling and draws, \`statistics\` computes means and medians accurately, \`sys.argv\` reads terminal arguments, and \`json\` parses API responses into native Python dicts and lists.

### Writing Your Own Modules
Any \`.py\` file with well-factored helper functions can be imported by another script (\`from currency_utils import convert_pi\`). Always protect CLI entry code with \`if __name__ == "__main__":\` so imports never trigger side effects.`,
          codeExamples: [
            {
              id: 'ex-py-w3-1a',
              title: 'Aggregating Practice Scores with statistics & json',
              language: 'python',
              code: `import json
import statistics

payload = '{"learner": "Amina", "scores": [78, 86, 94, 90]}'
record = json.loads(payload)
avg = statistics.mean(record["scores"])
med = statistics.median(record["scores"])

print(f"{record['learner']} -> mean: {avg:.1f}, median: {med:.1f}")`,
              explanation:
                'json.loads converts JSON text directly into a dict, letting statistics compute mean and median reliably.',
            },
          ],
          exercise: {
            id: 'exe-py-w3-1',
            title: 'Quiz Telemetry Analyzer with statistics & json',
            prompt:
              'Complete analyze_telemetry(json_text) that parses JSON text containing {"scores": [...]}, handles invalid JSON or empty score lists cleanly by returning {"count": 0, "mean": 0.0, "max": 0}, and otherwise returns count, rounded mean (2 decimals), and max score.',
            starterCode: `import json
import statistics


def analyze_telemetry(json_text: str) -> dict[str, float | int]:
    # Safely parse JSON and compute count, mean, max
    pass


if __name__ == "__main__":
    print(analyze_telemetry('{"scores": [80, 92, 85]}'))
    print(analyze_telemetry('{"scores": []}'))`,
            expectedBehavior:
              'Returns {"count": 3, "mean": 85.67, "max": 92} for valid data and zeroed stats for invalid/empty data.',
            hints: [
              'Wrap json.loads(...) in try ... except json.JSONDecodeError.',
              'Check isinstance(scores, list) and len(scores) > 0 before calling statistics.mean.',
            ],
            rubric: [
              'Catches json.JSONDecodeError cleanly.',
              'Guards against empty lists before statistics.mean / max.',
              'Rounds mean to 2 decimal places.',
            ],
          },
          quiz: {
            id: 'quiz-py-w3-1',
            title: 'Quick Check · Modules & Libraries',
            passingScore: 70,
            questions: [
              {
                id: 'q-w3-1-1',
                prompt: 'In `sys.argv`, what does `sys.argv[0]` contain?',
                options: [
                  'The first user flag',
                  'The total number of arguments',
                  'The name/path of the running Python script',
                  'The Python version string',
                ],
                correctIndex: 2,
                explanation: 'sys.argv[0] is always the script filename; user-supplied arguments begin at sys.argv[1].',
              },
              {
                id: 'q-w3-1-2',
                prompt: 'Which standard library function turns a JSON-formatted string into a Python dict or list?',
                options: ['json.dumps()', 'json.loads()', 'json.parse()', 'json.encode()'],
                correctIndex: 1,
                explanation: 'json.loads (load string) parses JSON text into Python objects; json.dumps serializes objects back to text.',
              },
              {
                id: 'q-w3-1-3',
                prompt: 'Why prefer `from random import choice` or `import random` cleanly at file top?',
                options: [
                  'Imports only work on line 1.',
                  'Top-level imports document dependencies clearly and execute once at module load.',
                  'It bypasses syntax checks.',
                  'Python deletes local imports.',
                ],
                correctIndex: 1,
                explanation: 'PEP 8 places imports at the top of modules for clarity and predictable initialization.',
              },
            ],
          },
        },
        {
          id: 'les-py-w3-2',
          moduleId: 'mod-py-w3',
          orderIndex: 7,
          title: 'Automated Unit Testing with assert & pytest',
          estimatedMinutes: 35,
          xpReward: 85,
          prerequisiteLessonId: 'les-py-w3-1',
          learningObjectives: [
            'Verify edge cases automatically using assert statements and pytest functions.',
            'Test both normal outputs and expected exceptions using pytest.raises.',
            'Refactor functions to return values instead of printing so every branch is testable.',
          ],
          contentMarkdown: `### Why Tests Save Hours Later
Manual testing—running your script and typing examples by hand—breaks down as soon as you change one line. **Unit tests** let you verify dozens of normal cases, boundary cases, and invalid inputs in milliseconds.

### Writing \`pytest\` Test Suites
1. Create a companion file named \`test_<module>.py\`.
2. Write functions starting with \`test_\` (e.g., \`def test_zero_discount():\`).
3. Assert exact outputs (\`assert calculate_discount(100, "pro") == 0.15\`) and verify failure modes (\`with pytest.raises(ValueError):\`).

Keep functions **pure** (take arguments, return values) instead of calling \`input()\` inside business logic—this single habit unlocks effortless testing.`,
          codeExamples: [
            {
              id: 'ex-py-w3-2a',
              title: 'Companion pytest Suite Testing Success & Error Branches',
              language: 'python',
              code: `# In test_rates.py
import pytest
from rates import compute_yield


def test_normal_yield():
    assert compute_yield(1, 0) == 0.25


def test_negative_level_raises():
    with pytest.raises(ValueError):
        compute_yield(-1, 0)`,
              explanation:
                'Tests stay short, deterministic, and validate both expected return values and expected ValueError guards.',
            },
          ],
          exercise: {
            id: 'exe-py-w3-2',
            title: 'Write Testable Logic + Complete pytest Cases',
            prompt:
              'Complete shorten_vowels(text) returning text with vowels (a, e, i, o, u, both cases) removed, and write three test functions test_lowercase_vowels, test_uppercase_vowels, and test_preserves_numbers_and_punctuation covering all edge cases.',
            starterCode: `def shorten_vowels(text: str) -> str:
    # Return text with all English vowels removed
    pass


def test_lowercase_vowels():
    # Assert "twitter" -> "twttr" and "python" -> "pythn"
    pass


def test_uppercase_vowels():
    # Assert "AEIOUChat" -> "Cht"
    pass


def test_preserves_numbers_and_punctuation():
    # Assert "CS50P!" -> "CS50P!"
    pass`,
            expectedBehavior:
              'shorten_vowels strips a/e/i/o/u case-insensitively while preserving digits, spaces, and punctuation; all 3 test_* functions pass assertions.',
            hints: [
              'Iterate over characters and skip those in "aeiouAEIOU".',
              'Use `assert shorten_vowels("twitter") == "twttr"` inside your test functions.',
            ],
            rubric: [
              'shorten_vowels preserves case of remaining consonants, digits, and punctuation.',
              'All three test functions use real assert statements covering normal, uppercase, and symbol inputs.',
            ],
          },
          quiz: {
            id: 'quiz-py-w3-2',
            title: 'Quick Check · Unit Testing & pytest',
            passingScore: 70,
            questions: [
              {
                id: 'q-w3-2-1',
                prompt: 'How must test functions be named so pytest discovers them automatically?',
                options: [
                  'verify_*',
                  'check_*',
                  'test_*',
                  'run_*',
                ],
                correctIndex: 2,
                explanation: 'pytest discovers files matching test_*.py / *_test.py and test functions prefixed with test_.',
              },
              {
                id: 'q-w3-2-2',
                prompt: 'Which refactor makes an interactive function easily unit-testable with pytest?',
                options: [
                  'Pass arguments as parameters and return the result instead of calling input() and print() inside.',
                  'Add time.sleep(2) before each calculation.',
                  'Store all data in global variables.',
                  'Catch every exception silently.',
                ],
                correctIndex: 0,
                explanation: 'Pure functions that accept parameters and return values require no simulated terminal typing in tests.',
              },
              {
                id: 'q-w3-2-3',
                prompt: 'How do you assert in pytest that calling `parse(-5)` raises ValueError?',
                options: [
                  'assert parse(-5) == ValueError',
                  'with pytest.raises(ValueError): parse(-5)',
                  'try: parse(-5)',
                  'pytest.expect_crash(parse, -5)',
                ],
                correctIndex: 1,
                explanation: 'The `with pytest.raises(ValueError):` context manager passes only if ValueError is raised inside its block.',
              },
            ],
          },
        },
      ],
      project: {
        id: 'proj-py-w3',
        title: 'Week 3 Mini-Project · Tested Currency & Reward Rate Utility',
        isCapstone: false,
        xpReward: 140,
        description:
          'Create currency.py containing pure conversion and validation functions plus a matching test_currency.py pytest suite verifying valid decimals, rounding, negative-amount rejection, and unknown currency errors.',
        deliverables: [
          'currency.py with convert_pi_to_sqt(amount_pi, rate) and validate_rate(rate).',
          'Raise ValueError for negative amounts or non-positive rates.',
          'test_currency.py containing at least 4 focused pytest test functions.',
        ],
        starterFiles: {
          'currency.py': `def convert_pi_to_sqt(amount_pi: float, rate: float = 12.5) -> float:
    # Validate inputs and return rounded SQT amount
    pass`,
          'test_currency.py': `import pytest
from currency import convert_pi_to_sqt


def test_standard_conversion():
    pass`,
        },
        rubric: [
          'Separates library code from tests cleanly.',
          'Includes pytest.raises checks for invalid negative/zero inputs.',
          'Tests cover normal, boundary, and error paths.',
        ],
      },
    },

    // =========================================================================
    // WEEK 4: FILE I/O & REGULAR EXPRESSIONS
    // =========================================================================
    {
      id: 'mod-py-w4',
      courseId: PYTHON_FOUNDATIONS_COURSE_ID,
      weekNumber: 4,
      orderIndex: 4,
      title: 'Week 4 · File I/O, CSV Processing & Regular Expressions',
      summary:
        'Persist and analyze real files safely with context managers and the csv module, then validate and extract complex text patterns cleanly using Python regular expressions (re).',
      learningObjectives: [
        'Read and write text and CSV files reliably using `with open(...)` and `csv.DictReader` / `csv.DictWriter`.',
        'Handle missing files (`FileNotFoundError`) and clean line endings gracefully.',
        'Construct and test regex patterns with anchors (^, $), character classes, quantifiers, and capture groups.',
      ],
      lessons: [
        {
          id: 'les-py-w4-1',
          moduleId: 'mod-py-w4',
          orderIndex: 8,
          title: 'Safe File I/O & CSV Data Pipelines',
          estimatedMinutes: 35,
          xpReward: 80,
          prerequisiteLessonId: 'les-py-w3-2',
          learningObjectives: [
            'Use `with open(path, mode, encoding="utf-8")` so file handles always close automatically.',
            'Parse tabular files reliably with `csv.DictReader` instead of naive `.split(",")`.',
            'Count meaningful lines of code or filter/transform records to a new CSV file.',
          ],
          contentMarkdown: `### Why \`with open(...)\` Beats Manual \`.close()\`
When you open a file using \`with open("scores.csv", "r", encoding="utf-8") as file:\`, Python automatically closes the file handle even if an exception occurs mid-read.

### Why \`csv.DictReader\` Beats \`line.split(",")\`
Real CSV fields often contain commas inside quotes (e.g., \`"Python, Part 1", 95\`). Python’s \`csv\` module parses quoted fields accurately, and \`csv.DictReader\` lets you access columns by header name like \`row["score"]\` instead of brittle index numbers.`,
          codeExamples: [
            {
              id: 'ex-py-w4-1a',
              title: 'Counting Valid Non-Comment Code Lines & Reading CSV Rows',
              language: 'python',
              code: `import csv


def count_code_lines(lines: list[str]) -> int:
    total = 0
    for line in lines:
        stripped = line.lstrip()
        if not stripped or stripped.startswith("#"):
            continue
        total += 1
    return total


def summarize_csv_rows(csv_lines: list[str]) -> list[dict[str, str]]:
    reader = csv.DictReader(csv_lines)
    return [row for row in reader if int(row.get("xp", "0")) >= 50]`,
              explanation:
                'Skipping blank and `#` comment lines mirrors real code complexity counters; csv.DictReader reads headers automatically.',
            },
          ],
          exercise: {
            id: 'exe-py-w4-1',
            title: 'Code Line Counter & CSV Name Splitter',
            prompt:
              'Complete count_effective_loc(source_lines) ignoring blank lines and lines beginning with "#" (after leading whitespace), and normalize_csv_records(rows) that splits "Last, First" student names into {"first": ..., "last": ..., "track": ...}.',
            starterCode: `def count_effective_loc(source_lines: list[str]) -> int:
    # Ignore empty/whitespace-only lines and lines starting with '#'
    pass


def normalize_csv_records(rows: list[dict[str, str]]) -> list[dict[str, str]]:
    # Split row["name"] ("Last, First") into separate trimmed first & last keys
    pass


if __name__ == "__main__":
    sample = ["# header", "   ", "def hi():", "    return 'hi'  # inline"]
    print("LOC:", count_effective_loc(sample))`,
            expectedBehavior:
              'count_effective_loc returns 2 for sample (inline comments on code lines still count as code), and normalize_csv_records splits "Doe, Ada" cleanly.',
            hints: [
              'Check `stripped = line.strip()`: if not stripped or stripped.startswith("#"): continue.',
              'Split row["name"] with `last, first = [p.strip() for p in row["name"].split(",", 1)]`.',
            ],
            rubric: [
              'Handles whitespace-indented comments and blank lines accurately.',
              'Uses split(",", 1) cleanly to avoid extra-comma breaks.',
            ],
          },
          quiz: {
            id: 'quiz-py-w4-1',
            title: 'Quick Check · File I/O & CSV',
            passingScore: 70,
            questions: [
              {
                id: 'q-w4-1-1',
                prompt: 'What file mode appends new lines to the end of a file without erasing existing data?',
                options: ['"r"', '"w"', '"a"', '"x"'],
                correctIndex: 2,
                explanation: '"w" truncates and overwrites a file, whereas "a" appends cleanly at the end.',
              },
              {
                id: 'q-w4-1-2',
                prompt: 'Why use `csv.DictReader` instead of splitting each line by ","?',
                options: [
                  'csv.DictReader handles quoted commas and maps columns by header name.',
                  'split() removes numbers.',
                  'csv.DictReader works only on Windows.',
                  'split() skips the first 10 lines.',
                ],
                correctIndex: 0,
                explanation: 'Quoted fields like "Turing, Alan" would break naive .split(","), whereas csv.DictReader handles RFC-4180 CSV quoting.',
              },
              {
                id: 'q-w4-1-3',
                prompt: 'What is the main advantage of the `with open(...) as f:` statement?',
                options: [
                  'It guarantees automatic file closing even if an error is raised.',
                  'It converts files to PDF.',
                  'It sorts lines alphabetically.',
                  'It bypasses permissions.',
                ],
                correctIndex: 0,
                explanation: 'Context managers guarantee deterministic resource cleanup when exiting the `with` block.',
              },
            ],
          },
        },
        {
          id: 'les-py-w4-2',
          moduleId: 'mod-py-w4',
          orderIndex: 9,
          title: 'Regular Expressions (re) for Pattern Validation & Extraction',
          estimatedMinutes: 35,
          xpReward: 85,
          prerequisiteLessonId: 'les-py-w4-1',
          learningObjectives: [
            'Anchor validation patterns accurately with ^ and $ plus raw strings (r"...").',
            'Use re.search, re.fullmatch, and capturing groups to extract structured values.',
            'Combine non-capturing groups (?:...) and flags like re.IGNORECASE safely.',
          ],
          contentMarkdown: `### Why Raw Strings (\`r"..."\`) Are Mandatory for Regex
Backslashes like \`\\d\` (digits) or \`\\w\` (word characters) mean special sequences inside regular Python strings. Always prefix patterns with \`r\` (\`r"^\\d{1,3}\\.\\d{1,3}$"\`) so backslashes pass untouched to the \`re\` engine.

### Validation vs Extraction
- **Validation**: Anchor both ends with \`^\` and \`$\` (or \`re.fullmatch(...)\`) so extra junk at the start or end cannot sneak past.
- **Extraction**: Wrap key sections in parentheses \`(...)\` and inspect \`match.group(1)\`, \`match.group(2)\`. Use \`(?:...)\` when grouping alternatives without needing to capture them.`,
          codeExamples: [
            {
              id: 'ex-py-w4-2a',
              title: 'Validating Semantic Versions & Extracting Pi Handles',
              language: 'python',
              code: `import re

VERSION_RE = re.compile(r"^v?(\\d+)\\.(\\d+)\\.(\\d+)$")
HANDLE_RE = re.compile(r"^@([a-z0-9_]{3,20})$", re.IGNORECASE)

m = HANDLE_RE.search("@WaelIame")
if m:
    print("Valid Pioneer handle:", m.group(1).lower())

v = VERSION_RE.match("v1.2.0")
if v:
    print("Major/Minor/Patch:", v.groups())`,
              explanation:
                'Anchored patterns prevent partial false positives like "@user!!", while capture groups extract the exact clean identifier.',
            },
          ],
          exercise: {
            id: 'exe-py-w4-2',
            title: '12-Hour to 24-Hour Time Converter & IPv4 Validator',
            prompt:
              'Complete validate_ipv4(ip) returning True only for 4 dot-separated octets each between 0 and 255, and convert_time_to_24h(text) transforming "9:05 AM to 5:30 PM" into "09:05 to 17:30" (raising ValueError on invalid times like 13:00 AM or 9:65 PM).',
            starterCode: `import re


def validate_ipv4(ip: str) -> bool:
    # Use regex + integer bounds check 0..255
    pass


def convert_time_to_24h(text: str) -> str:
    # Match H(:MM)? AM/PM to H(:MM)? AM/PM and return 24h string
    pass`,
            expectedBehavior:
              'validate_ipv4("192.168.1.1") -> True, "275.3.6.28" -> False. convert_time_to_24h("12:00 AM to 12:00 PM") -> "00:00 to 12:00".',
            hints: [
              'In regex, capture 4 digit groups `r"^(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})$"` and verify `0 <= int(g) <= 255`.',
              'Handle edge cases carefully: 12 AM becomes 00, while 12 PM stays 12.',
            ],
            rubric: [
              'Anchors regex cleanly with ^ and $ (no trailing newline trap: consider \\Z or fullmatch).',
              'Handles 12 AM -> 00 and 12 PM -> 12 accurately.',
              'Raises ValueError on out-of-range minutes (>= 60) or hours (> 12).',
            ],
          },
          quiz: {
            id: 'quiz-py-w4-2',
            title: 'Quick Check · Regular Expressions',
            passingScore: 70,
            questions: [
              {
                id: 'q-w4-2-1',
                prompt: 'In regex, what does a literal dot match vs an unescaped dot `.`?',
                options: [
                  'Both match only periods.',
                  '`.` matches almost any single character; `\\.` matches a literal period.',
                  '`\\.` repeats zero or more times.',
                  '`.` matches digits only.',
                ],
                correctIndex: 1,
                explanation: 'Always escape literal dots as `\\.` when matching emails, decimals, or IPv4 addresses.',
              },
              {
                id: 'q-w4-2-2',
                prompt: 'Which quantifier matches 1 or more occurrences of the preceding token?',
                options: ['*', '?', '+', '{0}'],
                correctIndex: 2,
                explanation: '`+` requires at least 1 match, `*` allows 0 or more, and `?` allows 0 or 1.',
              },
              {
                id: 'q-w4-2-3',
                prompt: 'Why anchor a validation regex with `^` and `$` (or use `re.fullmatch`)?',
                options: [
                  'Without anchors, re.search succeeds if ANY substring inside messy text matches.',
                  'Anchors encrypt the string.',
                  'Anchors convert strings to uppercase.',
                  'Python raises TypeError without ^ and $.',
                ],
                correctIndex: 0,
                explanation: 'Without anchors, `re.search(r"\\d{4}", "abc1234xyz")` matches even though the whole string is invalid.',
              },
            ],
          },
        },
      ],
      project: {
        id: 'proj-py-w4',
        title: 'Week 4 Mini-Project · Clean Student Enrollment CSV Validator',
        isCapstone: false,
        xpReward: 150,
        description:
          'Build a CSV sanitizer combining csv.DictReader and re validation: read messy student enrollment rows ("Last, First", email, Pi handle), filter invalid handles via regex, and export clean normalized records.',
        deliverables: [
          'Parse input rows via csv.DictReader.',
          'Validate handle format `^@[a-z0-9_]{3,20}$` case-insensitively and email pattern.',
          'Output clean dicts with separated first/last names and a list of rejected row errors.',
        ],
        starterFiles: {
          'validator.py': `import csv
import re

HANDLE_PATTERN = re.compile(r"^@[a-z0-9_]{3,20}$", re.IGNORECASE)


def process_enrollments(csv_lines: list[str]) -> tuple[list[dict[str, str]], list[str]]:
    # Return (valid_records, error_messages)
    pass`,
        },
        rubric: [
          'Properly combines csv module parsing with anchored regex validation.',
          'Separates valid outputs cleanly from validation error reports.',
        ],
      },
    },

    // =========================================================================
    // WEEK 5: OBJECT-ORIENTED PROGRAMMING & PYTHONIC PATTERNS
    // =========================================================================
    {
      id: 'mod-py-w5',
      courseId: PYTHON_FOUNDATIONS_COURSE_ID,
      weekNumber: 5,
      orderIndex: 5,
      title: 'Week 5 · Object-Oriented Design & Pythonic Patterns',
      summary:
        'Model real-world domain entities using classes, constructors, `@property` invariants, dunder methods, and operator overloading—paired with clean Pythonic idioms like sets, comprehensions, and type hints.',
      learningObjectives: [
        'Encapsulate state and behavior in Python classes using `__init__` and instance methods.',
        'Protect attributes cleanly using `@property` getters and validating setters.',
        'Customize string rendering (`__str__`) and rich idioms (sets, list/dict comprehensions, unpacking).',
      ],
      lessons: [
        {
          id: 'les-py-w5-1',
          moduleId: 'mod-py-w5',
          orderIndex: 10,
          title: 'Classes, __init__, @property Validation & __str__',
          estimatedMinutes: 35,
          xpReward: 85,
          prerequisiteLessonId: 'les-py-w4-2',
          learningObjectives: [
            'Define custom types with clean `__init__` initialization and instance methods.',
            'Enforce invariants centrally using `@property` and `@<name>.setter`.',
            'Implement readable `__str__` representations and `@classmethod` alternate constructors.',
          ],
          contentMarkdown: `### Why Classes Exist
When your data needs **validation rules and behaviors attached together**, plain dictionaries fall short because anyone can overwrite \`student["xp"] = -500\`. A class groups attributes and methods into a reliable blueprint.

### Guarding Invariants with \`@property\`
Writing a \`@property\` getter plus \`@attr.setter\` runs validation automatically whenever someone initializes *or* mutates an object (\`account.balance = -10\` raises \`ValueError\` every single time).

### Special ("Dunder") Methods
- \`__init__\`: configures a new instance.
- \`__str__\`: formats human-readable output for \`print(obj)\`.
- \`__add__\`: lets objects combine naturally with \`+\` when domain math makes sense.`,
          codeExamples: [
            {
              id: 'ex-py-w5-1a',
              title: 'Validated Pioneer Profile Class with @property',
              language: 'python',
              code: `class PioneerAccount:
    def __init__(self, username: str, xp: int = 0):
        self.username = username
        self.xp = xp

    @property
    def xp(self) -> int:
        return self._xp

    @xp.setter
    def xp(self, value: int) -> None:
        if value < 0:
            raise ValueError("XP cannot be negative")
        self._xp = value

    def earn(self, amount: int) -> None:
        if amount <= 0:
            raise ValueError("Amount must be positive")
        self.xp += amount

    def __str__(self) -> str:
        return f"@{self.username} ({self.xp} XP)"`,
              explanation:
                'Assigning `self.xp = xp` inside __init__ invokes the `@xp.setter` automatically so invalid initial values are rejected too.',
            },
          ],
          exercise: {
            id: 'exe-py-w5-1',
            title: 'Cookie Jar / SQT Vault Capacity Class',
            prompt:
              'Implement SkillVault(capacity=100) supporting .deposit(n), .withdraw(n), `@property capacity`, `@property size`, and `__str__` returning "⚡" repeated `size` times. Raise ValueError if capacity < 0, n < 0, deposit exceeds capacity, or withdraw exceeds current size.',
            starterCode: `class SkillVault:
    def __init__(self, capacity: int = 100):
        # Validate capacity >= 0 and initialize size = 0
        pass

    def __str__(self) -> str:
        return "⚡" * self.size

    def deposit(self, n: int) -> None:
        pass

    def withdraw(self, n: int) -> None:
        pass

    @property
    def capacity(self) -> int:
        pass

    @property
    def size(self) -> int:
        pass`,
            expectedBehavior:
              'SkillVault(5) starts at size 0; deposit(3) makes str(vault) == "⚡⚡⚡"; deposit(4) raises ValueError.',
            hints: [
              'Store backing attributes as self._capacity and self._size.',
              'Check `if not isinstance(capacity, int) or capacity < 0: raise ValueError(...)`.',
            ],
            rubric: [
              'All invariants enforce ValueError on negative/overflow/underflow operations.',
              'Properties expose read/controlled access cleanly without leaking raw state bugs.',
            ],
          },
          quiz: {
            id: 'quiz-py-w5-1',
            title: 'Quick Check · Object-Oriented Python',
            passingScore: 70,
            questions: [
              {
                id: 'q-w5-1-1',
                prompt: 'What is the first parameter passed automatically to every standard Python instance method?',
                options: ['this', 'cls', 'self', 'super'],
                correctIndex: 2,
                explanation: 'Instance methods receive the current object instance as `self`; `@classmethod` receives the class as `cls`.',
              },
              {
                id: 'q-w5-1-2',
                prompt: 'Why write `self.xp = xp` (without underscore) inside `__init__` when a `@xp.setter` is defined?',
                options: [
                  'So __init__ routes through the setter validation automatically.',
                  'Python forbids underscores inside __init__.',
                  'It makes the attribute global.',
                  'It creates a tuple instead of an int.',
                ],
                correctIndex: 0,
                explanation: 'Routing initialization through the property setter avoids duplicating validation logic.',
              },
              {
                id: 'q-w5-1-3',
                prompt: 'Which dunder method controls what `print(my_object)` outputs?',
                options: ['__init__', '__str__', '__len__', '__call__'],
                correctIndex: 1,
                explanation: '__str__ defines the readable string representation used by str() and print().',
              },
            ],
          },
        },
        {
          id: 'les-py-w5-2',
          moduleId: 'mod-py-w5',
          orderIndex: 11,
          title: 'Pythonic Patterns: Sets, Comprehensions, Type Hints & Generators',
          estimatedMinutes: 30,
          xpReward: 85,
          prerequisiteLessonId: 'les-py-w5-1',
          learningObjectives: [
            'Deduplicate collections and check fast membership using Python `set`.',
            'Transform and filter data cleanly with list and dictionary comprehensions.',
            'Handle flexible arguments (`*args`, `**kwargs`) and write clear type annotations.',
          ],
          contentMarkdown: `### Writing Concise, Idiomatic Python
Once you understand loops and classes, Python offers expressive tools that replace verbose boilerplate with readable 1-liners:

- **\`set\`**: Automatically removes duplicates (\`unique_tags = sorted(set(tags))\`) and offers instant \`O(1)\` membership checks.
- **Comprehensions**: \`passed = [s["name"] for s in students if s["score"] >= 70]\` filters and maps a list in one clear expression.
- **Unpacking & Type Hints**: Unpack tuples cleanly (\`first, last = name.split()\`) and annotate function signatures (\`def score(items: list[int]) -> float:\`) so editors catch bugs early.`,
          codeExamples: [
            {
              id: 'ex-py-w5-2a',
              title: 'Deduplicating Tags & Mapping Honors with Comprehensions',
              language: 'python',
              code: `submissions = [
    {"user": "Amina", "track": "Python", "score": 92},
    {"user": "Omar", "track": "Python", "score": 64},
    {"user": "Amina", "track": "SQL", "score": 88},
]

unique_learners = sorted({row["user"] for row in submissions})
honors = {row["user"]: row["score"] for row in submissions if row["score"] >= 85}
print("Unique:", unique_learners)
print("Honors:", honors)`,
              explanation:
                'Set comprehensions `{...}` deduplicate learner names automatically while dict comprehensions map qualifying scores.',
            },
          ],
          exercise: {
            id: 'exe-py-w5-2',
            title: 'Comprehension & Deduplication Analytics Helper',
            prompt:
              'Complete summarize_completions(records) accepting a list of {"user": str, "lesson": str, "score": int} dicts and returning {"unique_users": sorted list of unique usernames, "top_scores": dict mapping user -> highest score achieved where score >= 80}.',
            starterCode: `def summarize_completions(records: list[dict]) -> dict:
    # Use sets and comprehensions cleanly
    pass


if __name__ == "__main__":
    sample = [
        {"user": "wael", "lesson": "L1", "score": 95},
        {"user": "sara", "lesson": "L1", "score": 72},
        {"user": "wael", "lesson": "L2", "score": 88},
    ]
    print(summarize_completions(sample))`,
            expectedBehavior:
              'Returns {"unique_users": ["sara", "wael"], "top_scores": {"wael": 95}}.',
            hints: [
              'Sort a set comprehension: sorted({r["user"] for r in records}).',
              'Update max score cleanly with a loop or comprehension helper for scores >= 80.',
            ],
            rubric: [
              'Uses set deduplication + sorted() for deterministic unique_users output.',
              'Correctly keeps the highest score (>= 80) per user.',
            ],
          },
          quiz: {
            id: 'quiz-py-w5-2',
            title: 'Quick Check · Pythonic Patterns',
            passingScore: 70,
            questions: [
              {
                id: 'q-w5-2-1',
                prompt: 'What does `{x for x in [1, 2, 2, 3]}` produce?',
                options: ['[1, 2, 2, 3]', '{1, 2, 3} (a set)', '(1, 2, 3)', 'SyntaxError'],
                correctIndex: 1,
                explanation: 'Curly braces without colons create a set comprehension, automatically deduplicating values.',
              },
              {
                id: 'q-w5-2-2',
                prompt: 'What does `*args` collect inside a function signature `def log(tag, *args):`?',
                options: [
                  'Keyword arguments as a dict',
                  'Any extra positional arguments as a tuple',
                  'Only strings',
                  'File paths',
                ],
                correctIndex: 1,
                explanation: '*args captures variable positional arguments into a tuple; **kwargs captures keyword arguments into a dict.',
              },
              {
                id: 'q-w5-2-3',
                prompt: 'Which comprehension squares only even numbers from `nums`?',
                options: [
                  '[n * n for n in nums if n % 2 == 0]',
                  '[n * n if n % 2 == 0 for n in nums]',
                  '[n ** 2 where n % 2 == 0]',
                  'map(even, nums)',
                ],
                correctIndex: 0,
                explanation: 'Filter `if` clauses go after the `for` clause in list comprehensions.',
              },
            ],
          },
        },
      ],
      project: {
        id: 'proj-py-w5',
        title: 'Week 5 Mini-Project · Pioneer Vault Account Class & Test Suite',
        isCapstone: false,
        xpReward: 160,
        description:
          'Design a `PioneerVault` class supporting owner validation, deposit/withdrawal bounds with `@property`, transfer between two vaults (`transfer_to`), `__str__` reporting, and a `pytest` suite.',
        deliverables: [
          'PioneerVault class with `@property balance`, `@property handle`, deposit(), withdraw(), and transfer_to().',
          'Handle validation regex `^@[a-z0-9_]{3,20}$`.',
          'Companion test_vault.py covering valid transfers and ValueError guards.',
        ],
        starterFiles: {
          'vault.py': `import re


class PioneerVault:
    def __init__(self, handle: str, balance: float = 0.0):
        pass`,
        },
        rubric: [
          'Enforces handle regex and non-negative balance invariants via @property.',
          'transfer_to() prevents partial updates if withdrawal fails.',
        ],
      },
    },

    // =========================================================================
    // WEEK 6: CAPSTONE ENGINEERING & FINAL COURSE ASSESSMENT
    // =========================================================================
    {
      id: 'mod-py-w6',
      courseId: PYTHON_FOUNDATIONS_COURSE_ID,
      weekNumber: 6,
      orderIndex: 6,
      title: 'Week 6 · Capstone Architecture & Final Course Assessment',
      summary:
        'Unite every skill from Weeks 1–5—modular functions, clean data structures, regex/CSV validation, OOP design, and pytest verification—to ship your original Python Capstone Project and pass the Final Assessment.',
      learningObjectives: [
        'Architect a standalone `project.py` CLI/utility application featuring `main()` and at least 3 custom testable top-level functions.',
        'Deliver a matching `test_project.py` suite covering happy paths, edge cases, and error conditions.',
        'Demonstrate mastery across functions, collections, exceptions, files, regex, and OOP on the Final Assessment.',
      ],
      lessons: [
        {
          id: 'les-py-w6-1',
          moduleId: 'mod-py-w6',
          orderIndex: 12,
          title: 'Designing, Structuring & Testing Your Final Python Capstone',
          estimatedMinutes: 40,
          xpReward: 100,
          prerequisiteLessonId: 'les-py-w5-2',
          learningObjectives: [
            'Structure `project.py` cleanly around `main()` and 3+ top-level functions.',
            'Write an accompanying `test_project.py` verifying each top-level function independently.',
            'Document setup, usage examples, and design choices clearly.',
          ],
          contentMarkdown: `### Capstone Blueprint (Modeled on Professional Python Standards)
A great beginner-to-practical capstone solves a real problem cleanly—such as a **Study Habit CSV Tracker**, **Expense & Pi Budget Analyzer**, **CLI Flashcard Trainer**, or **Markdown Task Manager**.

### Structural Contract for \`project.py\` + \`test_project.py\`
1. Place \`main()\` inside \`project.py\`.
2. Define **at least three additional top-level functions** in \`project.py\` (not nested inside \`main\` or locked inside classes alone) so \`test_project.py\` can import and test each one directly.
3. Combine at least **two** Week 4–5 techniques: e.g., CSV or JSON persistence + regex validation or a clean domain class.
4. Pair every top-level function with thorough \`pytest\` tests in \`test_project.py\`.`,
          codeExamples: [
            {
              id: 'ex-py-w6-1a',
              title: 'Capstone Module Contract: project.py & test_project.py',
              language: 'python',
              code: `# project.py skeleton
import re

TASK_RE = re.compile(r"^\\[([ xX])\\]\\s+(.+)$")


def parse_task_line(line: str) -> dict[str, object]:
    m = TASK_RE.fullmatch(line.strip())
    if not m:
        raise ValueError("Invalid task syntax")
    return {"done": m.group(1).lower() == "x", "title": m.group(2).strip()}


def compute_completion_rate(tasks: list[dict[str, object]]) -> float:
    if not tasks:
        return 0.0
    done = sum(1 for t in tasks if t.get("done"))
    return round((done / len(tasks)) * 100, 1)


def format_summary_line(title: str, rate: float) -> str:
    return f"{title}: {rate:.1f}% complete"


def main():
    sample = ["[x] Variables", "[x] Loops", "[ ] Capstone"]
    parsed = [parse_task_line(item) for item in sample]
    rate = compute_completion_rate(parsed)
    print(format_summary_line("Python Path", rate))


if __name__ == "__main__":
    main()`,
              explanation:
                'Notice how main() orchestrates UI output while parse_task_line, compute_completion_rate, and format_summary_line remain clean top-level functions ready for test_project.py.',
            },
          ],
          exercise: {
            id: 'exe-py-w6-1',
            title: 'Capstone Readiness Pre-Flight Check',
            prompt:
              'Complete parse_task_line(line) and compute_completion_rate(tasks) plus write two verification tests test_parse_valid_and_invalid and test_completion_rate_empty_and_partial.',
            starterCode: `import re

TASK_RE = re.compile(r"^\\[([ xX])\\]\\s+(.+)$")


def parse_task_line(line: str) -> dict[str, object]:
    # Raise ValueError if line doesn't match "[x] Task" or "[ ] Task"
    pass


def compute_completion_rate(tasks: list[dict[str, object]]) -> float:
    # Return 0.0 for empty list, otherwise percentage rounded to 1 decimal
    pass`,
            expectedBehavior:
              'parse_task_line("[x] Ship project") -> {"done": True, "title": "Ship project"}; empty task list returns 0.0.',
            hints: [
              'Use TASK_RE.fullmatch(line.strip()) so whitespace around lines is safe.',
              'Handle empty task list explicitly before dividing by len(tasks).',
            ],
            rubric: [
              'Top-level pure functions work cleanly when imported independently.',
              'ZeroDivisionError guarded when tasks list is empty.',
            ],
          },
          quiz: {
            id: 'quiz-py-w6-1',
            title: 'Quick Check · Capstone Engineering Standards',
            passingScore: 70,
            questions: [
              {
                id: 'q-w6-1-1',
                prompt: 'In the capstone contract (`project.py`), why keep at least 3 helper functions at module top level?',
                options: [
                  'Because test_project.py imports and tests those top-level functions directly.',
                  'Because Python allows at most 3 classes.',
                  'Because main() cannot contain loops.',
                  'To disable regex checks.',
                ],
                correctIndex: 0,
                explanation: 'Top-level functions give pytest a clean, direct public API to verify independently of CLI input/output.',
              },
              {
                id: 'q-w6-1-2',
                prompt: 'Which combination best demonstrates Week 1–5 mastery in a practical Python project?',
                options: [
                  'One 200-line script using global variables and bare except:',
                  'Modular functions, clean error handling, CSV/JSON or regex processing, and pytest tests',
                  'Hardcoded print() statements without any user input or logic',
                  'Skipping edge-case tests',
                ],
                correctIndex: 1,
                explanation: 'Clean architecture pairs modular pure functions, validated I/O, and automated tests.',
              },
              {
                id: 'q-w6-1-3',
                prompt: 'What should `compute_completion_rate([])` return instead of crashing with ZeroDivisionError?',
                options: ['0.0', 'None', '-1', '"NaN"'],
                correctIndex: 0,
                explanation: 'Guarding empty inputs with an early `if not tasks: return 0.0` keeps callers and analytics crash-free.',
              },
            ],
          },
        },
      ],
      project: {
        id: 'proj-py-capstone',
        title: 'Week 6 Final Capstone · End-to-End Python Utility (`project.py` + `test_project.py`)',
        isCapstone: true,
        xpReward: 300,
        description:
          'Design, implement, and test a complete real-world Python project (e.g., Personal Study Log Analyzer, Pi Budget & Fee CLI Tracker, or Regex Log Auditor) featuring `main()`, at least 3 top-level testable functions, file/CSV or OOP data modeling, and a `test_project.py` test suite.',
        deliverables: [
          'Complete `project.py` with `main()` and >= 3 top-level pure/helper functions.',
          'Include error handling (`try/except` or `ValueError`), plus file/CSV/regex or class modeling.',
          'Include `test_project.py` with `test_*` functions verifying normal, edge, and invalid inputs.',
          'Brief reflection describing what your tool solves and how you tested edge cases.',
        ],
        starterFiles: {
          'project.py': `def main():
    pass


def feature_one(value: str) -> str:
    pass


def feature_two(items: list[float]) -> float:
    pass


def feature_three(record: dict) -> bool:
    pass


if __name__ == "__main__":
    main()`,
          'test_project.py': `from project import feature_one, feature_two, feature_three


def test_feature_one():
    pass`,
        },
        rubric: [
          'Contains `main()` plus at least 3 distinct top-level testable functions.',
          'Handles invalid input or empty collections gracefully without unhandled crashes.',
          'Accompanied by meaningful `test_*` assertions in test_project.py.',
          'Clean naming, type hints, and clear README/reflection summary.',
        ],
      },
    },
  ],
  finalAssessmentQuiz: {
    id: 'quiz-py-final-exam',
    title: 'Python Foundations · Final Comprehensive Assessment',
    passingScore: 75,
    questions: [
      {
        id: 'q-final-1',
        prompt: 'What does `"  PYTHON 101 ".strip().lower()` return?',
        options: ['"python101"', '"python 101"', '"PYTHON 101"', '"  python 101 "'],
        correctIndex: 1,
        explanation: '.strip() removes only outer whitespace, keeping internal spaces intact, and .lower() lowercases letters.',
      },
      {
        id: 'q-final-2',
        prompt: 'What is printed by: `x = 10; y = "5"; print(x + int(y))`?',
        options: ['105', '15', 'TypeError', '"15"'],
        correctIndex: 1,
        explanation: 'int("5") converts the string to integer 5, and 10 + 5 equals 15.',
      },
      {
        id: 'q-final-3',
        prompt: 'Which statement guarantees safe resource cleanup when reading a CSV file?',
        options: [
          'f = open("data.csv")',
          'with open("data.csv", "r", encoding="utf-8") as f:',
          'read_csv_forever("data.csv")',
          'try: open("data.csv")',
        ],
        correctIndex: 1,
        explanation: 'A `with` context manager automatically closes the file handle upon exiting the block.',
      },
      {
        id: 'q-final-4',
        prompt: 'When `d = {"a": 1}`, what happens when running `d.get("b", 0)`?',
        options: [
          'Raises KeyError',
          'Returns None',
          'Returns 0 without mutating d',
          'Adds "b": 0 into d',
        ],
        correctIndex: 2,
        explanation: 'dict.get(key, default) returns the fallback value safely without raising KeyError or modifying the dictionary.',
      },
      {
        id: 'q-final-5',
        prompt: 'Which regex pattern strictly matches an entire string consisting of exactly 4 digits?',
        options: ['r"\\d{4}"', 'r"^\\d{4}$"', 'r"[0-9]+"', 'r"\\w{4}"'],
        correctIndex: 1,
        explanation: 'Anchors ^ and $ enforce that the full string matches 4 digits with no surrounding extra characters.',
      },
      {
        id: 'q-final-6',
        prompt: 'Why combine `@property` and `@balance.setter` on a Python class?',
        options: [
          'To automatically validate invariants whenever balance is read or modified',
          'To prevent classes from having __init__',
          'To run loops twice as fast',
          'To hide syntax errors',
        ],
        correctIndex: 0,
        explanation: 'Property setters intercept attribute assignments like `obj.balance = -5` and enforce rules centrally.',
      },
      {
        id: 'q-final-7',
        prompt: 'In pytest, which construct checks that `withdraw(500)` raises `ValueError`?',
        options: [
          'assert withdraw(500) == ValueError',
          'with pytest.raises(ValueError): withdraw(500)',
          'if ValueError: withdraw(500)',
          'except ValueError: pass',
        ],
        correctIndex: 1,
        explanation: '`pytest.raises(ValueError)` passes if and only if the expected exception is raised inside the `with` block.',
      },
      {
        id: 'q-final-8',
        prompt: 'Which Python snippet creates a sorted list of unique lowercase words from `words`?',
        options: [
          'sorted({w.lower() for w in words})',
          '[w.lower() for w in words]',
          'set(words).sort()',
          'dict(words)',
        ],
        correctIndex: 0,
        explanation: 'A set comprehension `{w.lower() for w in words}` deduplicates words, and `sorted(...)` returns a sorted list.',
      },
    ],
  },
};

export const INITIAL_CURRICULUM_VERSIONS: Record<string, CurriculumVersionSnapshot[]> = {
  [PYTHON_FOUNDATIONS_COURSE_ID]: [
    {
      id: 'ver-py-1-0-0',
      courseId: PYTHON_FOUNDATIONS_COURSE_ID,
      versionTag: '1.0.0',
      changelog:
        'Initial 6-week Python Foundations pilot curriculum: 6 weekly modules, 12 progressive lessons, 5 mini-projects, Week 6 Capstone (project.py + test_project.py), and 8-question Final Assessment.',
      publishedBy: 'waeliame',
      createdAt: '2026-12-08T12:00:00.000Z',
    },
  ],
};
