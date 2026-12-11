/**
 * Built-in MIPS example programs for the Examples menu.
 */
export const EXAMPLE_PROGRAMS = [
    {
        id: 'mixed-program',
        title: 'Mixed Program',
        code: `# Mixed Program: arithmetic, logic, SLT, memory, loop, J, NOP
ADDI $t0, $zero, 10
ADDI $t1, $zero, 5
ADD  $t2, $t0, $t1      # $t2 = 15
SUB  $t3, $t0, $t1      # $t3 = 5
AND  $t4, $t0, $t1      # $t4 = 0
OR   $t5, $t0, $t1      # $t5 = 15
SLT  $t6, $t1, $t0      # $t6 = 1 (5 < 10)
SW   $t2, 0($zero)      # Mem[0] = 15
LW   $s0, 0($zero)      # $s0 = 15
ADDI $s1, $zero, 0      # sum = 0
ADDI $s2, $zero, 1      # i = 1
ADDI $s3, $zero, 4      # limit = 4
loop:
BEQ  $s2, $s3, done
ADD  $s1, $s1, $s2      # sum += i (1+2+3 = 6)
ADDI $s2, $s2, 1
J    loop
done:
NOP
SW   $s1, 4($zero)      # Mem[4] = 6`
    },
    {
        id: 'basic-math',
        title: 'Basic Math',
        code: `# Basic Math: $t0=10, $t1=5, $t2=15, $t3=5
ADDI $t0, $zero, 10
ADDI $t1, $zero, 5
ADD  $t2, $t0, $t1
SUB  $t3, $t0, $t1`
    },
    {
        id: 'logic',
        title: 'Logic',
        code: `# Bitwise AND, OR, and negative immediate
ADDI $t0, $zero, 0x00F0
ADDI $t1, $zero, 0b10101010
AND  $t2, $t0, $t1
OR   $t3, $t0, $t1
ADDI $t4, $zero, -5`
    },
    {
        id: 'memory',
        title: 'Memory',
        code: `# Store words to Data Memory and load back
ADDI $t0, $zero, 42
SW   $t0, 0($zero)
ADDI $t1, $zero, 18
SW   $t1, 4($zero)
LW   $s0, 0($zero)
LW   $s1, 4($zero)
ADD  $s2, $s0, $s1`
    },
    {
        id: 'branch-loop',
        title: 'Branch Loop',
        code: `# Conditional branch + SLT comparison
ADDI $t0, $zero, 7
ADDI $t1, $zero, 3
SLT  $t2, $t1, $t0
BEQ  $t0, $t1, done
ADDI $s0, $zero, 100
BEQ  $t0, $t0, done
ADDI $s0, $zero, 999
done:
ADDI $s1, $s0, 1`
    },
    {
        id: 'sum-1-to-10',
        title: 'Sum 1 to 10',
        code: `# Loop adding 1..10 into $s0 (55)
ADDI $t0, $zero, 1
ADDI $t1, $zero, 11
ADDI $s0, $zero, 0
loop:
BEQ  $t0, $t1, done
ADD  $s0, $s0, $t0
ADDI $t0, $t0, 1
J    loop
done:
SW   $s0, 0($zero)`
    }
];
